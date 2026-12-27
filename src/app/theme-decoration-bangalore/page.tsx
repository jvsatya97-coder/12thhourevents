import type { Metadata } from 'next';
import CityServiceTemplate from '@/components/CityServiceTemplate';
import { fetchProductsServer } from '@/lib/products';
import { generateCityMetadata } from '@/lib/cityMetadata';
import Link from 'next/link';
import { THEME_PAGES } from '@/lib/themePages';

export const metadata: Metadata = generateCityMetadata({ serviceName: 'Theme Decoration', cityName: 'Bangalore', serviceSlug: 'theme-decoration', citySlug: 'bangalore' });

export default async function Page() {
  const allProducts = await fetchProductsServer();
  const initialProducts = allProducts.filter(p => p.cat.toLowerCase().trim() === 'theme');
  return (
    <>
      <CityServiceTemplate
        cat="theme" serviceName="Theme Decoration" serviceSlug="theme-decoration" emoji="🎨"
        citySlug="bangalore" cityName="Bangalore"
        initialProducts={initialProducts}
      />
      <section className="py-10 bg-white">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Popular themes in Bangalore</h2>
          <div className="flex flex-wrap justify-center gap-3">
            {THEME_PAGES.map(x => (
              <Link key={x.slug} href={`/theme-decoration-bangalore/${x.slug}`} className="px-4 py-2 bg-white border border-gray-200 rounded-full text-sm font-medium hover:border-orange-300 hover:text-orange-600 transition text-gray-700">{x.emoji} {x.name}</Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
