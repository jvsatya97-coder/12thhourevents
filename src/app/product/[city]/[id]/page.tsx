import type { Metadata } from 'next';
import ProductContent from './ProductContent';
import { fetchProducts, getPrice } from '@/lib/products';
import { DOMAIN, CITIES } from '@/lib/config';

// Cache each rendered product page for 5 minutes (built on first visit, then served instantly)
// instead of re-rendering on every request and waiting on the product sheet each time.
export const revalidate = 300;

// Empty list = nothing is pre-built at deploy time; each city/product page is generated on its
// first visit and then cached (with the revalidate window above) like the other landing pages.
export async function generateStaticParams() {
  return [];
}

// The page body loads its data in the browser, so the server must never hang on a slow product sheet:
// give up after a few seconds (generic title/no schema) instead of leaving visitors and Googlebot waiting or hitting a 5xx.
const SERVER_FETCH_TIMEOUT_MS = 4000;

interface PageProps {
  params: Promise<{ city: string; id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { city, id } = await params;
  const decodedId = (() => { try { return decodeURIComponent(id); } catch { return id; } })();
  const cityName = CITIES.find(c => c.slug === city)?.name || city;

  try {
    const products = await fetchProducts(SERVER_FETCH_TIMEOUT_MS);
    const product = products.find(p => p.id === id)
      || products.find(p => p.id === decodedId)
      || products.find(p => p.id.toLowerCase().trim() === decodedId.toLowerCase().trim());

    if (product) {
      const price = getPrice(product, city) || product.price || '';
      const imgUrl = product.imgs?.[0] || product.img || '';
      const title = `${product.name} in ${cityName} | 12th Hour Events`;
      const description = `Book ${product.name} in ${cityName}${price ? ` from ${price}` : ''}. Same-day setup available. ${product.incs.slice(0, 3).join(', ')}. Book now on WhatsApp!`;
      const canonical = `${DOMAIN}/product/${city}/${encodeURIComponent(product.id)}`;

      // Build hreflang alternates for all city variants so Google treats
      // them as intentional city-specific pages, not duplicate content.
      const languages: Record<string, string> = { 'x-default': canonical };
      CITIES.forEach(c => {
        languages[`en-IN-${c.slug}`] = `${DOMAIN}/product/${c.slug}/${encodeURIComponent(product.id)}`;
      });

      return {
        title,
        description,
        alternates: { canonical, languages },
        openGraph: {
          title,
          description,
          type: 'website',
          url: canonical,
          images: imgUrl ? [{ url: imgUrl, width: 800, height: 800, alt: product.name }] : [],
        },
        twitter: {
          card: 'summary_large_image',
          title,
          description,
          images: imgUrl ? [imgUrl] : [],
        },
      };
    }
  } catch {
    // Fall through to default
  }

  // Don't noindex on fetch failure — Google may already have the page cached.
  // Let the page be indexed with a generic title rather than blocking it entirely.
  return {
    title: 'Decoration Package | 12th Hour Events',
    description: 'View decoration package details. Same-day setup available. Book on WhatsApp in 2 mins!',
  };
}

export default async function ProductCityPage({ params }: PageProps) {
  const { city, id } = await params;

  let productSchema: string | null = null;
  const cityName = CITIES.find(c => c.slug === city)?.name || city;

  try {
    const products = await fetchProducts(SERVER_FETCH_TIMEOUT_MS);
    const decodedId = (() => { try { return decodeURIComponent(id); } catch { return id; } })();
    const product = products.find(p => p.id === id)
      || products.find(p => p.id === decodedId)
      || products.find(p => p.id.toLowerCase().trim() === decodedId.toLowerCase().trim());

    if (product) {
      const price = getPrice(product, city);
      const priceNum = price ? parseFloat(price.replace(/[^\d.]/g, '')) : null;
      const imgUrl = product.imgs?.[0] || product.img || '';

      productSchema = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: `${product.name} decoration package in ${cityName}. ${product.incs.slice(0, 5).join('. ')}.`,
        image: imgUrl ? [imgUrl] : [],
        brand: { '@type': 'Brand', name: '12th Hour Events' },
        offers: {
          '@type': 'Offer',
          priceCurrency: 'INR',
          ...(priceNum ? { price: priceNum } : {}),
          priceValidUntil: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          availability: 'https://schema.org/InStock',
          url: `${DOMAIN}/product/${city}/${encodeURIComponent(product.id)}`,
          areaServed: { '@type': 'City', name: cityName },
          seller: { '@type': 'Organization', name: '12th Hour Events' },
        },
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: '4.9',
          reviewCount: '500',
          bestRating: '5',
        },
      });
    }
  } catch {
    // Skip schema if fetch fails
  }

  return (
    <div>
      {productSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: productSchema }}
        />
      )}
      <ProductContent id={id} initialCity={city} />
    </div>
  );
}
