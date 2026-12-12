---
template: explorer
title: Checkout service
subtitle: How an order goes from the cart to a parcel
---
Every order in the web shop goes through the checkout service. Select a node to see what it does.

## A Order path

```flow LR
(Shopper) -> Storefront | web app -> *Checkout API | order rules
Checkout API <-> Payments | cards and wallets
Checkout API -> Fulfilment | pick, pack, ship
Checkout API --> [(Orders DB)]: write
group Edge: Shopper, Storefront
group Core: Checkout API, Payments, Orders DB
```

```steps
Storefront: The shopper fills the cart and presses Pay.
Checkout API: Checks the stock, prices the order, and asks for the payment.
Payments: Authorizes the card and returns a payment ID.
Fulfilment: Picks, packs, and ships the parcel.
```

### Checkout API

```kv
Input: cart, shipping address
Output: order ID, payment ID
Timeout: 10 s for each call to Payments
```

## B Fulfilment

```flow TB
Pick list -> Pick -> Pack -> Label -> Ship
Scanner <-> Pack: scan
Ship --> Pick list: next order
```

```steps
Pick list: The warehouse prints the items of one order.
Pick: A picker collects the items.
Pack: The packer checks the items and boxes them.
Label: The carrier label goes on the box.
Ship: The carrier collects the box.
```
