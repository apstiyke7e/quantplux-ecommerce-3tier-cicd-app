import test from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/app.js";

test("rejects an order with invalid customer details before database access", async () => {
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/orders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerName: "A", customerEmail: "not-an-email", items: [] }),
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /customer name/i);
  } finally {
    server.close();
  }
});

test("rejects malformed cart quantities before database access", async () => {
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/orders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Avery Stone",
        customerEmail: "avery@example.com",
        items: [{ productId: 1, quantity: 0 }],
      }),
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /order item/i);
  } finally {
    server.close();
  }
});
