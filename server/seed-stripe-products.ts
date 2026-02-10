import { getUncachableStripeClient } from './stripeClient';

async function seedStripeProducts() {
  const stripe = await getUncachableStripeClient();
  
  console.log('Creating Axyl subscription products in Stripe...');

  // Create Pro Plan
  const proPlan = await stripe.products.create({
    name: 'Axyl Pro',
    description: 'For regular AI users - 500 credits/month',
    metadata: {
      tier: 'pro',
      credits_monthly: '500',
      has_video_access: 'false',
    },
  });

  const proPrice = await stripe.prices.create({
    product: proPlan.id,
    unit_amount: 999, // $9.99
    currency: 'usd',
    recurring: { interval: 'month' },
  });

  console.log(`Created Pro Plan: ${proPlan.id} with price ${proPrice.id}`);

  // Create Power Plan
  const powerPlan = await stripe.products.create({
    name: 'Axyl Power',
    description: 'For power users - 2000 credits/month',
    metadata: {
      tier: 'power',
      credits_monthly: '2000',
      has_video_access: 'false',
    },
  });

  const powerPrice = await stripe.prices.create({
    product: powerPlan.id,
    unit_amount: 2499, // $24.99
    currency: 'usd',
    recurring: { interval: 'month' },
  });

  console.log(`Created Power Plan: ${powerPlan.id} with price ${powerPrice.id}`);

  // Create Creator Plan (includes video)
  const creatorPlan = await stripe.products.create({
    name: 'Axyl Creator',
    description: 'For creators - 5000 credits/month + Video generation',
    metadata: {
      tier: 'creator',
      credits_monthly: '5000',
      has_video_access: 'true',
    },
  });

  const creatorPrice = await stripe.prices.create({
    product: creatorPlan.id,
    unit_amount: 4999, // $49.99
    currency: 'usd',
    recurring: { interval: 'month' },
  });

  console.log(`Created Creator Plan: ${creatorPlan.id} with price ${creatorPrice.id}`);

  // Create Credit Packs (one-time purchases)
  const creditPack100 = await stripe.products.create({
    name: 'Axyl 100 Credits',
    description: 'One-time purchase of 100 credits',
    metadata: {
      type: 'credit_pack',
      credits: '100',
    },
  });

  const creditPack100Price = await stripe.prices.create({
    product: creditPack100.id,
    unit_amount: 199, // $1.99
    currency: 'usd',
  });

  console.log(`Created 100 Credits Pack: ${creditPack100.id} with price ${creditPack100Price.id}`);

  const creditPack500 = await stripe.products.create({
    name: 'Axyl 500 Credits',
    description: 'One-time purchase of 500 credits - 20% bonus',
    metadata: {
      type: 'credit_pack',
      credits: '500',
    },
  });

  const creditPack500Price = await stripe.prices.create({
    product: creditPack500.id,
    unit_amount: 799, // $7.99
    currency: 'usd',
  });

  console.log(`Created 500 Credits Pack: ${creditPack500.id} with price ${creditPack500Price.id}`);

  const creditPack1000 = await stripe.products.create({
    name: 'Axyl 1000 Credits',
    description: 'One-time purchase of 1000 credits - 50% bonus',
    metadata: {
      type: 'credit_pack',
      credits: '1000',
    },
  });

  const creditPack1000Price = await stripe.prices.create({
    product: creditPack1000.id,
    unit_amount: 1499, // $14.99
    currency: 'usd',
  });

  console.log(`Created 1000 Credits Pack: ${creditPack1000.id} with price ${creditPack1000Price.id}`);

  console.log('\nAll products created successfully!');
  console.log('\nSubscription Products:');
  console.log(`  Pro ($9.99/mo): ${proPlan.id} -> ${proPrice.id}`);
  console.log(`  Power ($24.99/mo): ${powerPlan.id} -> ${powerPrice.id}`);
  console.log(`  Creator ($49.99/mo): ${creatorPlan.id} -> ${creatorPrice.id}`);
  console.log('\nCredit Packs:');
  console.log(`  100 Credits ($1.99): ${creditPack100.id} -> ${creditPack100Price.id}`);
  console.log(`  500 Credits ($7.99): ${creditPack500.id} -> ${creditPack500Price.id}`);
  console.log(`  1000 Credits ($14.99): ${creditPack1000.id} -> ${creditPack1000Price.id}`);
}

seedStripeProducts().catch(console.error);
