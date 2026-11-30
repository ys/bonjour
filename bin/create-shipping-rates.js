#!/usr/bin/env node
/**
 * Create the zine shipping rates in Stripe (5€ France, 7€ Mondial Relay
 * Europe, 10€ Europe, 15€ worldwide), archive the previous ones, and point
 * the "zine" set of data/shipping.json at the new rates.
 *
 * Usage: node bin/create-shipping-rates.js
 * Reads STRIPE_SECRET_KEY from .env. Safe to rerun: a rate whose
 * metadata.key already exists is reused. A Stripe shipping rate's name
 * can't be edited, hence new rates.
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const Stripe = require("stripe");

const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
const DATA = path.join(__dirname, "..", "data", "shipping.json");
const IN_PERSON = { name: "Free • In person", value: "shr_1Uc51SFaA8Wpl3EpMoSTMEuT" };

// French versions created on 2026-11-18 (twice), to archive.
const ARCHIVE = [
  "shr_1Ud7pNFaA8Wpl3Ep9ZxxoNLL",
  "shr_1Ud7pOFaA8Wpl3EpLmzzfBqm",
  "shr_1Ud7pOFaA8Wpl3EpCpQhbIQA",
  "shr_1Ud7pOFaA8Wpl3EpXm3eM7XF",
];

const RATES = [
  { key: "fr_5", label: "5€ • France", display_name: "France", amount: 500, min: 2, max: 5 },
  {
    key: "eu_relais_7",
    label: "7€ • Mondial Relay: Belgium, Luxembourg, Netherlands, Spain, Portugal",
    display_name: "Mondial Relay pickup point, Belgium, Luxembourg, Netherlands, Spain, Portugal",
    amount: 700,
    min: 3,
    max: 6,
  },
  { key: "eu_10", label: "10€ • Europe", display_name: "Europe", amount: 1000, min: 3, max: 8 },
  { key: "monde_15", label: "15€ • Worldwide", display_name: "Worldwide", amount: 1500, min: 5, max: 15 },
];

(async () => {
  const existing = await stripe.shippingRates.list({ active: true, limit: 100 });
  const live = [];

  for (const r of RATES) {
    let rate = existing.data.find((x) => x.metadata && x.metadata.key === r.key);
    if (rate) {
      console.log(`${r.key}: exists (${rate.id})`);
    } else {
      rate = await stripe.shippingRates.create({
        display_name: r.display_name,
        type: "fixed_amount",
        fixed_amount: { amount: r.amount, currency: "eur" },
        delivery_estimate: {
          minimum: { unit: "business_day", value: r.min },
          maximum: { unit: "business_day", value: r.max },
        },
        metadata: { key: r.key },
      });
      console.log(`${r.key}: created (${rate.id})`);
    }
    live.push({ name: r.label, value: rate.id });
  }

  for (const id of ARCHIVE) {
    await stripe.shippingRates.update(id, { active: false });
    console.log(`archived ${id}`);
  }

  const data = JSON.parse(fs.readFileSync(DATA, "utf8"));
  data.sets.zine.live = [...live, IN_PERSON];
  let out = JSON.stringify(data, null, 2);
  out = out.replace(/\{\n\s+"name": (".*?"),\n\s+"value": (".*?")\n\s+\}/g, '{ "name": $1, "value": $2 }');
  fs.writeFileSync(DATA, out + "\n");
  console.log("data/shipping.json updated");
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
