# Invoice Generator — 2026-12-04

A working invoice builder in a single HTML file. Fill in your details, add
line items, switch VAT on, and the invoice updates live on paper as you type.
Hit **Print / PDF** and your browser turns it into a PDF.

## Why it exists

Freelancers and small merchants in Nigeria keep sending the same three-line
WhatsApp invoice and losing money to arithmetic mistakes. This does the sum,
formats the currency properly and prints something a client will take
seriously — without asking them to sign up for anything.

## Features

- Live paper preview that updates as you type
- Unlimited line items with quantity and rate
- 7.5% VAT toggle (Nigerian rate) and five currencies
- Auto-generated invoice number, issue date and 14-day due date
- Saved invoices in `localStorage` (last 20, reopenable and deletable)
- Print stylesheet that produces a clean white A4 invoice
- No server, no account, no network calls — works offline

## Files

```
index.html   the whole build (markup, styles, logic)
meta.json    gallery metadata
```

## Keyboard and accessibility

- Every field has a real `<label>`
- Tab order follows the form layout
- Visible focus rings on every control
- `prefers-reduced-motion` respected

## Idea

Daily build #1 — utility category.
