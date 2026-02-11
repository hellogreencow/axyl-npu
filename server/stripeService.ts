import { db } from './db';
import { sql } from 'drizzle-orm';
import { getUncachableStripeClient } from './stripeClient';

// Cache for products/prices to avoid repeated API calls
let productsCache: any[] | null = null;
let productsCacheTime: number = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export class StripeService {
  async createCustomer(email: string, visitorId: string) {
    const stripe = await getUncachableStripeClient();
    return await stripe.customers.create({
      email,
      metadata: { visitorId },
    });
  }

  async createCheckoutSession(
    customerId: string, 
    priceId: string, 
    successUrl: string, 
    cancelUrl: string,
    mode: 'subscription' | 'payment' = 'subscription'
  ) {
    const stripe = await getUncachableStripeClient();
    return await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      mode,
      success_url: successUrl,
      cancel_url: cancelUrl,
    });
  }

  async createCustomerPortalSession(customerId: string, returnUrl: string) {
    const stripe = await getUncachableStripeClient();
    return await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
  }

  async getProduct(productId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.products WHERE id = ${productId}`
    );
    return result.rows[0] || null;
  }

  async listProducts(active = true) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.products WHERE active = ${active}`
    );
    return result.rows;
  }

  async listProductsWithPrices(active = true) {
    const result = await db.execute(
      sql`
        SELECT 
          p.id as product_id,
          p.name as product_name,
          p.description as product_description,
          p.active as product_active,
          p.metadata as product_metadata,
          pr.id as price_id,
          pr.unit_amount,
          pr.currency,
          pr.recurring,
          pr.active as price_active
        FROM stripe.products p
        LEFT JOIN stripe.prices pr ON pr.product = p.id AND pr.active = true
        WHERE p.active = ${active}
        ORDER BY p.id, pr.unit_amount
      `
    );
    return result.rows;
  }

  async getPrice(priceId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.prices WHERE id = ${priceId}`
    );
    return result.rows[0] || null;
  }

  async getSubscription(subscriptionId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.subscriptions WHERE id = ${subscriptionId}`
    );
    return result.rows[0] || null;
  }

  async getCustomerSubscriptions(customerId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.subscriptions WHERE customer = ${customerId} ORDER BY created DESC`
    );
    return result.rows;
  }

  async getProductsWithPricesFromStripe(): Promise<any[]> {
    // Return cached data if still valid
    if (productsCache && Date.now() - productsCacheTime < CACHE_TTL) {
      return productsCache;
    }

    const stripe = await getUncachableStripeClient();
    
    // Fetch all active products
    const products = await stripe.products.list({ active: true, limit: 100 });
    
    // Fetch all active prices
    const prices = await stripe.prices.list({ active: true, limit: 100 });
    
    // Combine products with their prices
    const productsWithPrices = products.data.map(product => ({
      ...product,
      prices: prices.data.filter(price => price.product === product.id)
    }));
    
    productsCache = productsWithPrices;
    productsCacheTime = Date.now();
    
    return productsWithPrices;
  }

  async getPriceByTierName(tierName: string): Promise<{ priceId: string; productId: string } | null> {
    const products = await this.getProductsWithPricesFromStripe();
    
    const product = products.find(p => p.metadata?.tier === tierName);
    if (!product || product.prices.length === 0) return null;
    
    return { 
      priceId: product.prices[0].id, 
      productId: product.id 
    };
  }

  async getPriceByCreditAmount(credits: number): Promise<{ priceId: string; productId: string } | null> {
    const products = await this.getProductsWithPricesFromStripe();
    
    const product = products.find(p => 
      p.metadata?.type === 'credit_pack' && 
      p.metadata?.credits === credits.toString()
    );
    if (!product || product.prices.length === 0) return null;
    
    return { 
      priceId: product.prices[0].id, 
      productId: product.id 
    };
  }

  async createPaymentIntent(customerId: string, amount: number, currency: string = 'usd', metadata: Record<string, string> = {}) {
    const stripe = await getUncachableStripeClient();
    return await stripe.paymentIntents.create({
      customer: customerId,
      amount,
      currency,
      metadata,
      automatic_payment_methods: { enabled: true },
    });
  }

  async createEphemeralKey(customerId: string) {
    const stripe = await getUncachableStripeClient();
    return await stripe.ephemeralKeys.create(
      { customer: customerId },
      { apiVersion: '2025-08-27.basil' }
    );
  }
}

export const stripeService = new StripeService();
