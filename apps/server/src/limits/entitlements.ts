import type { Config } from '../config.ts';

export type Feature = 'no_ads' | 'unlimited';

export function can(user: { plan: 'free' | 'premium' }, feature: Feature, config: Pick<Config, 'MONETIZATION'>): boolean {
  void feature;
  if (config.MONETIZATION === 'off') return true;
  return user.plan === 'premium';
}

export const entitlementsFor = (user: { plan: 'free' | 'premium' }, config: Pick<Config, 'MONETIZATION'>) => ({ no_ads: can(user, 'no_ads', config) });
