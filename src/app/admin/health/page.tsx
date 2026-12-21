import type { Metadata } from 'next';
import HealthClient from './HealthClient';

export const metadata: Metadata = {
  title: 'Lead Health | 12th Hour Events Admin',
  robots: { index: false, follow: false },
};

export default function HealthPage() {
  return <HealthClient />;
}
