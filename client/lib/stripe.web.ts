import React from 'react';

export function StripeProvider({ children, ...rest }: { children: React.ReactNode; publishableKey?: string; [key: string]: any }) {
  return children as React.ReactElement;
}

export function useStripe() {
  return {
    initPaymentSheet: async (_params: any) => ({ error: { code: 'Unavailable', message: 'In-app payments are not available on web. Please use the Stripe checkout option.' } as any }),
    presentPaymentSheet: async () => ({ error: { code: 'Unavailable', message: 'In-app payments are not available on web.' } as any }),
  };
}
