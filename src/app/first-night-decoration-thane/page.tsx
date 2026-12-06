import type { Metadata } from 'next';
import CityServiceTemplate from '@/components/CityServiceTemplate';
import { fetchProductsServer } from '@/lib/products';
import { generateCityMetadata } from '@/lib/cityMetadata';

export const metadata: Metadata = generateCityMetadata({ serviceName: 'First Night Decoration', cityName: 'Thane', serviceSlug: 'first-night-decoration', citySlug: 'thane' });

export default async function Page() {
  const allProducts = await fetchProductsServer();
  const initialProducts = allProducts.filter(p => p.cat.toLowerCase().trim() === 'firstnight');
  return <CityServiceTemplate
    cat="firstnight" serviceName="First Night Decoration" serviceSlug="first-night-decoration" emoji="🌹"
    citySlug="thane" cityName="Thane"
    initialProducts={initialProducts}
  />;
}
