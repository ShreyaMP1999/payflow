package com.payflow.service;

import com.payflow.entity.Product;
import com.payflow.repository.ProductRepository;
import java.time.Instant;
import java.time.format.DateTimeFormatterBuilder;
import java.util.*;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class RegisterService {
  public static class StockConflict extends IllegalArgumentException {
    public StockConflict(String message) { super(message); }
  }

  public record SaleItem(long id, int quantity, int priceCents) {}
  public record Line(long id, String name, int quantity, int priceCents) {
    SaleItem item() { return new SaleItem(id, quantity, priceCents); }
  }
  public record Receipt(String key, String created, int discount, int total, boolean refunded, List<Line> lines) {}

  private final JdbcTemplate db;
  private final ProductRepository products;

  public RegisterService(JdbcTemplate db, ProductRepository products) {
    this.db = db;
    this.products = products;
  }

  // Serialize writes per cashier so simultaneous retries see the committed receipt.
  private long cashier(String email, boolean lock) {
    var ids = db.queryForList("select id from users where email=? and cashier=true" +
        (lock ? " for update" : ""), Long.class, email);
    if (ids.isEmpty()) throw new IllegalArgumentException("Cashier access required");
    return ids.getFirst();
  }

  private Product lock(long id) {
    return products.findByIdForUpdate(id)
        .orElseThrow(() -> new IllegalArgumentException("Product unavailable"));
  }

  public Product setStock(String email, long id, int expected, int stock) {
    long owner = cashier(email, true);
    Product p = lock(id);
    if (stock < 0 || p.getStock() != expected)
      throw new IllegalArgumentException("Invalid or stale count. Sync first.");
    p.setStock(stock);
    audit("stock", owner, Long.toString(id));
    return p;
  }

  private List<Receipt> read(long owner, String key) {
    String sql = "select * from receipts where cashier_id=? ";
    return db.query(sql + (key == null ? "order by created desc limit 50" : "and sale_key=?"),
        (rs, row) -> {
          String k = rs.getString("sale_key");
          var lines = db.query("select * from receipt_lines where sale_key=? order by product_id",
              (l, i) -> new Line(l.getLong("product_id"), l.getString("name"),
                  l.getInt("quantity"), l.getInt("price_cents")), k);
          return new Receipt(k, rs.getString("created"), rs.getInt("discount"),
              rs.getInt("total"), rs.getBoolean("refunded"), lines);
        }, key == null ? new Object[]{owner} : new Object[]{owner, key});
  }

  public List<Receipt> history(String email) {
    return read(cashier(email, false), null);
  }

  public Receipt sell(String email, String key, List<SaleItem> items, int discount) {
    long owner = cashier(email, true);
    if (!key.matches("[a-zA-Z0-9-]{8,64}") || discount < 0 || discount > 100 ||
        items.isEmpty() || items.size() > 100)
      throw new IllegalArgumentException("Invalid sale");
    var sorted = items.stream().sorted(Comparator.comparingLong(SaleItem::id)).toList();
    var previous = read(owner, key);
    if (!previous.isEmpty()) {
      Receipt r = previous.getFirst();
      if (r.discount() != discount || !r.lines().stream().map(Line::item).toList().equals(sorted))
        throw new IllegalArgumentException("Transaction key already used");
      return r;
    }

    List<Line> lines = new ArrayList<>();
    long subtotal = 0;
    long last = 0;
    for (var item : sorted) {
      if (item.id() <= last || item.quantity() <= 0)
        throw new IllegalArgumentException("Invalid sale line");
      last = item.id();
      Product p = lock(last);
      if (p.getPriceCents() != item.priceCents() || item.priceCents() < 0 ||
          !p.getCurrency().equalsIgnoreCase("usd") || p.getStock() < item.quantity())
        throw new StockConflict("Check stock and price for " + p.getName());
      subtotal += (long)item.quantity() * item.priceCents();
      if (subtotal > Integer.MAX_VALUE) throw new IllegalArgumentException("Sale too large");
      p.setStock(p.getStock() - item.quantity());
      lines.add(new Line(last, p.getName(), item.quantity(), item.priceCents()));
    }
    int total = (int)((subtotal * (100 - discount) + 50) / 100);
    String created = new DateTimeFormatterBuilder().appendInstant(3).toFormatter().format(Instant.now());
    db.update("insert into receipts(sale_key,cashier_id,created,discount,total) values(?,?,?,?,?)",
        key, owner, created, discount, total);
    for (Line l : lines)
      db.update("insert into receipt_lines(sale_key,product_id,name,quantity,price_cents) values(?,?,?,?,?)",
          key, l.id(), l.name(), l.quantity(), l.priceCents());
    audit("sale", owner, key);
    return new Receipt(key, created, discount, total, false, lines);
  }

  public Receipt refund(String email, String key) {
    long owner = cashier(email, true);
    var r = read(owner, key).stream().findFirst()
        .orElseThrow(() -> new IllegalArgumentException("Receipt unavailable"));
    if (r.refunded()) return r;
    for (var line : r.lines()) {
      Product p = lock(line.id());
      p.setStock(Math.addExact(p.getStock(), line.quantity()));
    }
    db.update("update receipts set refunded=true where sale_key=?", key);
    audit("refund", owner, key);
    return new Receipt(key, r.created(), r.discount(), r.total(), true, r.lines());
  }

  private void audit(String event, long owner, String reference) {
    LoggerFactory.getLogger(RegisterService.class).atInfo().addKeyValue("event", event)
        .addKeyValue("cashier", owner).addKeyValue("reference", reference).log("POS write staged");
  }
}
