import type { Metadata } from 'next';
import InvoiceClient from './InvoiceClient';

export const metadata: Metadata = {
  title: 'Proforma and Tax Invoices | 12th Hour Events Admin',
  robots: { index: false, follow: false },
};

export default function InvoicePage() {
  return <InvoiceClient />;
}
