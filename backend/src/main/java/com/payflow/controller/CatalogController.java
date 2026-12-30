package com.payflow.controller;

import com.payflow.entity.Product;
import com.payflow.service.ProductService;
import java.util.List;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.stereotype.Controller;

@Controller
public class CatalogController {
  private final ProductService catalog;

  public CatalogController(ProductService catalog) {
    this.catalog = catalog;
  }

  @QueryMapping
  public List<Product> products() {
    return catalog.list();
  }
}
