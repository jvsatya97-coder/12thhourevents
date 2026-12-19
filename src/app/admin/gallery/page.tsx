import type { Metadata } from 'next';
import GalleryClient from './GalleryClient';

export const metadata: Metadata = {
  title: 'Work Gallery | 12th Hour Events Admin',
  robots: { index: false, follow: false },
};

export default function GalleryPage() {
  return <GalleryClient />;
}
