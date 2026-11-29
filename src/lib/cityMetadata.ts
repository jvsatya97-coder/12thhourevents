import type { Metadata } from 'next';
import { DOMAIN } from '@/lib/config';

// Service-specific SEO templates — keyword-rich, intent-matched
const SERVICE_META: Record<string, { title: (city: string) => string; description: (city: string) => string }> = {
  'birthday-decoration': {
    title: (city) => `Birthday Decoration in ${city} | Same-Day Setup — 12th Hour Events`,
    description: (city) => `Book birthday decoration in ${city} ✓ Balloon setups, fairy lights, theme décor ✓ Same-day available ✓ Prices from ₹999 ✓ 5000+ birthdays done ✓ WhatsApp in 2 mins — 12th Hour Events.`,
  },
  'theme-decoration': {
    title: (city) => `Theme Decoration in ${city} | Superhero, Unicorn & More — 12th Hour Events`,
    description: (city) => `Professional theme decoration in ${city} ✓ Superhero, unicorn, fairy, princess & 50+ themes ✓ Same-day setup ✓ From ₹1499 ✓ 5000+ events ✓ Book on WhatsApp in 2 mins — 12th Hour Events.`,
  },
  'activities': {
    title: (city) => `Kids Party Entertainment in ${city} | Magician, Face Painting — 12th Hour Events`,
    description: (city) => `Book kids party entertainers in ${city} ✓ Magicians, face painters, tattoo artists, balloon modelers & caricature artists ✓ Safe for all ages ✓ Same-day available ✓ WhatsApp in 2 mins — 12th Hour Events.`,
  },
  'pinterest-edition': {
    title: (city) => `Pinterest Decoration in ${city} | Aesthetic Party Setup — 12th Hour Events`,
    description: (city) => `Trending Pinterest-style decorations in ${city} ✓ Aesthetic balloon arches, neon signs, floral setups ✓ Same-day available ✓ Prices from ₹1499 ✓ WhatsApp in 2 mins — 12th Hour Events.`,
  },
  'anniversary-decoration': {
    title: (city) => `Anniversary Decoration in ${city} | Romantic Setup — 12th Hour Events`,
    description: (city) => `Romantic anniversary decoration in ${city} ✓ Rose petals, fairy lights, candles & balloon setups ✓ Surprise setups available ✓ From ₹999 ✓ 5000+ events ✓ Book on WhatsApp — 12th Hour Events.`,
  },
  'balloon-decoration': {
    title: (city) => `Balloon Decoration in ${city} | Arches, Columns & More — 12th Hour Events`,
    description: (city) => `Professional balloon decoration in ${city} ✓ Balloon arches, columns, bouquets & custom designs ✓ Same-day setup ✓ From ₹999 ✓ 5000+ events done ✓ WhatsApp in 2 mins — 12th Hour Events.`,
  },
  'baby-shower': {
    title: (city) => `Baby Shower Decoration in ${city} | Cute Setups — 12th Hour Events`,
    description: (city) => `Beautiful baby shower decoration in ${city} ✓ Balloon setups, floral décor, gender reveal themes ✓ Same-day available ✓ From ₹999 ✓ 5000+ events ✓ Book on WhatsApp — 12th Hour Events.`,
  },
  'welcome-baby': {
    title: (city) => `Welcome Baby Decoration in ${city} | Homecoming Setup — 12th Hour Events`,
    description: (city) => `Sweet welcome baby decoration in ${city} ✓ Hospital & home homecoming setups ✓ Balloons, banners & floral décor ✓ Same-day available ✓ From ₹999 ✓ WhatsApp in 2 mins — 12th Hour Events.`,
  },
  'bachelorette-party': {
    title: (city) => `Bachelorette Party Decoration in ${city} | Hen Party Setup — 12th Hour Events`,
    description: (city) => `Fun bachelorette party decoration in ${city} ✓ Neon signs, balloon setups, bride-to-be themes ✓ Same-day available ✓ From ₹999 ✓ 5000+ events ✓ Book on WhatsApp — 12th Hour Events.`,
  },
  'corporate-events': {
    title: (city) => `Corporate Event Decoration in ${city} | Office Party Setup — 12th Hour Events`,
    description: (city) => `Professional corporate event decoration in ${city} ✓ Office parties, product launches, award nights ✓ Branded setups available ✓ Same-day service ✓ WhatsApp in 2 mins — 12th Hour Events.`,
  },
};

const DEFAULT_META = {
  title: (serviceName: string, city: string) => `${serviceName} in ${city} | Same-Day Setup — 12th Hour Events`,
  description: (serviceName: string, city: string) =>
    `Book ${serviceName.toLowerCase()} in ${city} ✓ Same-day setup available ✓ 5000+ events done ✓ Transparent pricing from ₹999 ✓ WhatsApp booking in 2 mins — 12th Hour Events, #1 party decorators.`,
};

export function generateCityMetadata({
  serviceName,
  cityName,
  serviceSlug,
  citySlug,
}: {
  serviceName: string;
  cityName: string;
  serviceSlug?: string;
  citySlug?: string;
}): Metadata {
  const template = serviceSlug ? SERVICE_META[serviceSlug] : null;

  const title = template
    ? template.title(cityName)
    : DEFAULT_META.title(serviceName, cityName);

  const description = template
    ? template.description(cityName)
    : DEFAULT_META.description(serviceName, cityName);

  const url = serviceSlug && citySlug ? `${DOMAIN}/${serviceSlug}-${citySlug}` : DOMAIN;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      type: 'website',
      url,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}
