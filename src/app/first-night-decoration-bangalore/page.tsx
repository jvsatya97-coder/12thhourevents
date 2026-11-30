import type { Metadata } from 'next';
import CityServiceTemplate from '@/components/CityServiceTemplate';
import { fetchProductsServer } from '@/lib/products';
import { generateCityMetadata } from '@/lib/cityMetadata';

export const metadata: Metadata = generateCityMetadata({ serviceName: 'First Night Decoration', cityName: 'Bangalore', serviceSlug: 'first-night-decoration', citySlug: 'bangalore' });

export default async function Page() {
  const allProducts = await fetchProductsServer();
  const initialProducts = allProducts.filter(p => p.cat.toLowerCase().trim() === 'firstnight');
  return <CityServiceTemplate
    cat="firstnight" serviceName="First Night Decoration" serviceSlug="first-night-decoration" emoji="🌹"
    citySlug="bangalore" cityName="Bangalore"
    initialProducts={initialProducts}
  />;
}
