import { websiteUrl } from '../utils/website';

// Common domains that support 2FA
const SUPPORTS_2FA = [
  'google.com', 'gmail.com', 'facebook.com', 'twitter.com', 'x.com',
  'instagram.com', 'linkedin.com', 'microsoft.com', 'amazon.com', 'apple.com',
  'dropbox.com', 'slack.com', 'discord.com', 'reddit.com', 'paypal.com',
  'stripe.com', 'coinbase.com', 'binance.com', 'aws.amazon.com', 'digitalocean.com',
  'cloudflare.com', 'netlify.com', 'vercel.com', 'heroku.com', 'gitlab.com',
  'bitbucket.org', 'atlassian.com', 'notion.so', 'figma.com', 'adobe.com'
];

//TODO: Implement real 2FA check APIs

export const checkUrlSupports2FA = (url?: string): boolean => {
  const host = websiteUrl(url)?.hostname;
  return !!host && SUPPORTS_2FA.some((domain) => host === domain || host.endsWith(`.${domain}`));
};
