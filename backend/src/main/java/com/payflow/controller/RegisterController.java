package com.payflow.controller;

import com.payflow.entity.Product;
import com.payflow.service.RegisterService;
import com.payflow.service.RegisterService.*;
import graphql.GraphQLError;
import java.security.Principal;
import java.util.List;
import org.springframework.graphql.data.method.annotation.*;
import org.springframework.graphql.execution.ErrorType;
import org.springframework.stereotype.Controller;

@Controller
public class RegisterController {
  private final RegisterService register;

  public RegisterController(RegisterService register) {
    this.register = register;
  }

  private String email(Principal principal) {
    if (principal == null) throw new IllegalArgumentException("Sign in again");
    return principal.getName();
  }

  @QueryMapping
  public List<Receipt> receipts(Principal principal) {
    return register.history(email(principal));
  }

  @MutationMapping
  public Receipt sell(Principal principal, @Argument String key, @Argument List<SaleItem> items,
                      @Argument int discount) {
    return register.sell(email(principal), key, items, discount);
  }

  @MutationMapping
  public Receipt refund(Principal principal, @Argument String key) {
    return register.refund(email(principal), key);
  }

  @MutationMapping
  public Product setStock(Principal principal, @Argument long id, @Argument int expected, @Argument int stock) {
    return register.setStock(email(principal), id, expected, stock);
  }

  @GraphQlExceptionHandler
  public GraphQLError invalid(IllegalArgumentException ex) {
    var error = GraphQLError.newError().errorType(ErrorType.BAD_REQUEST).message(ex.getMessage());
    if (ex instanceof StockConflict)
      error.extensions(java.util.Map.of("code", "STOCK_CONFLICT"));
    return error.build();
  }
}
