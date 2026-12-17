import Stripe from 'stripe';

const secretKey = process.env.STRIPE_SECRET_KEY;

if (!secretKey) {
  throw new Error(
    'STRIPE_SECRET_KEY is missing. Add it to your .env file before starting the server.'
  );
}

// One shared Stripe client for the whole API.
const stripe = new Stripe(secretKey);

export default stripe;
