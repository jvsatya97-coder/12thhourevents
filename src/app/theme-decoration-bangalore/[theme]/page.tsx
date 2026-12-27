import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DOMAIN, WA_NUM } from '@/lib/config';
import { fetchProductsServer, Product } from '@/lib/products';
import { THEME_PAGES, getThemePage } from '@/lib/themePages';
import ProductCard from '@/components/ProductCard';

export const revalidate = 1800;
export const dynamicParams = false;
export function generateStaticParams() { return THEME_PAGES.map(t => ({ theme: t.slug })); }

async function themeProducts(slug: string): Promise<Product[]> {
  const t = getThemePage(slug);
  if (!t) return [];
  const all = await fetchProductsServer();
  const seen = new Set<string>();
  return all.filter(p => {
    if (seen.has(p.id) || !t.match.test(p.name)) return false;
    seen.add(p.id);
    return true;
  });
}

export async function generateMetadata({ params }: { params: Promise<{ theme: string }> }): Promise<Metadata> {
  const { theme } = await params;
  const t = getThemePage(theme);
  if (!t) return {};
  const products = await themeProducts(theme);
  const title = `${t.name} Birthday Decoration in Bangalore | 12th Hour Events`;
  const description = `${t.name} birthday decoration in Bangalore at home or venue. See packages and prices, then book on WhatsApp. ${t.intro}`.slice(0, 300);
  const url = `${DOMAIN}/theme-decoration-bangalore/${t.slug}`;
  return {
    title, description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website' },
    // Thin-page guard: only index the page once it has real packages to show.
    robots: products.length ? { index: true, follow: true } : { index: false, follow: true },
  };
}

export default async function Page({ params }: { params: Promise<{ theme: string }> }) {
  const { theme } = await params;
  const t = getThemePage(theme);
  if (!t) notFound();
  const products = await themeProducts(theme);
  const url = `${DOMAIN}/theme-decoration-bangalore/${t.slug}`;
  const faqs = [
    { q: `How much is ${t.name.toLowerCase()} birthday decoration in Bangalore?`, a: `Prices depend on the size of the setup and the extras you choose. The packages above show the price for Bangalore. Message us on WhatsApp with your date and area for an exact quote.` },
    { q: `Can you set up the ${t.name.toLowerCase()} at my home or a venue?`, a: `Yes. We set up at homes, apartment party halls, restaurants and banquet venues across Bangalore. Share your location on WhatsApp and we confirm.` },
    { q: 'How early should I book?', a: 'Book as early as you can, ideally a few days before the party, so we can plan the setup. For last-minute dates, message us on WhatsApp and we will tell you what is possible.' },
    { q: 'Can I add a magician or party games?', a: 'Yes. You can add a magician, mascots, game host and other kids activities to the same booking. They show up under the packages on each product page.' },
  ];
  const schemaFAQ = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
  const schemaCrumb = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: DOMAIN },
    { '@type': 'ListItem', position: 2, name: 'Theme Decoration in Bangalore', item: `${DOMAIN}/theme-decoration-bangalore` },
    { '@type': 'ListItem', position: 3, name: t.name, item: url },
  ] };
  const wa = `https://wa.me/${WA_NUM}?text=${encodeURIComponent(`Hi! I want ${t.name.toLowerCase()} birthday decoration in Bangalore.`)}`;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaFAQ) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaCrumb) }} />

      <section className="hero-bg text-white py-14 relative">
        <div className="relative z-10 max-w-4xl mx-auto px-4 text-center">
          <nav className="text-xs text-gray-400 mb-4" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-white">Home</Link><span className="mx-1">›</span>
            <Link href="/theme-decoration-bangalore" className="hover:text-white">Theme Decoration in Bangalore</Link><span className="mx-1">›</span>
            <span className="text-gray-200">{t.name}</span>
          </nav>
          <div className="text-5xl mb-3">{t.emoji}</div>
          <h1 className="text-3xl md:text-5xl font-extrabold mb-3">{t.name} Birthday Decoration in Bangalore</h1>
          <p className="text-gray-300 text-lg mb-6">{t.intro}</p>
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-pink px-8 py-3">📲 Get a quote on WhatsApp</a>
        </div>
      </section>

      <section className="py-12 max-w-screen-2xl mx-auto px-4">
        <h2 className="section-title">{t.name} <span className="grad-text">Packages in Bangalore</span></h2>
        <p className="section-sub">Prices shown for Bangalore</p>
        {products.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
            {products.map((p, i) => <ProductCard key={p.id} p={p} priority={i < 4} />)}
          </div>
        ) : (
          <p className="text-center text-gray-500">Packages for this theme are being updated. <a className="text-orange-600 font-semibold" href={wa}>Message us on WhatsApp</a> and we will share options.</p>
        )}
      </section>

      <section className="py-10 bg-white">
        <div className="max-w-4xl mx-auto px-4">
          <h2 className="text-2xl font-extrabold text-gray-800 mb-3">What a {t.name.toLowerCase()} setup can include</h2>
          <ul className="grid md:grid-cols-2 gap-2 text-gray-600">
            {t.ideas.map(i => <li key={i} className="bg-orange-50 border border-orange-100 rounded-xl px-4 py-2 text-sm">✓ {i}</li>)}
          </ul>
          <p className="text-sm text-gray-500 mt-4">Exact items depend on the package you pick. We confirm everything on WhatsApp before the booking.</p>
        </div>
      </section>

      <section className="py-10 bg-gray-50">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-2xl font-extrabold text-gray-800 mb-6 text-center">{t.name} decoration in Bangalore: FAQs</h2>
          <div className="space-y-4">
            {faqs.map(f => (
              <details key={f.q} className="bg-white rounded-2xl border border-gray-100 shadow-sm group">
                <summary className="px-5 py-4 font-semibold text-gray-800 cursor-pointer list-none flex justify-between items-center">{f.q}<span className="text-orange-500 group-open:rotate-180 transition-transform">▼</span></summary>
                <p className="px-5 pb-4 text-sm text-gray-600 leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="py-10 bg-white">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-xl font-bold text-gray-800 mb-4">More themes in Bangalore</h2>
          <div className="flex flex-wrap justify-center gap-3">
            {THEME_PAGES.filter(x => x.slug !== t.slug).map(x => (
              <Link key={x.slug} href={`/theme-decoration-bangalore/${x.slug}`} className="px-4 py-2 bg-white border border-gray-200 rounded-full text-sm font-medium hover:border-orange-300 hover:text-orange-600 transition text-gray-700">{x.emoji} {x.name}</Link>
            ))}
            <Link href="/theme-decoration-bangalore" className="px-4 py-2 bg-orange-50 border border-orange-200 rounded-full text-sm font-semibold text-orange-600">All theme packages</Link>
            <Link href="/birthday-decoration-bangalore" className="px-4 py-2 bg-orange-50 border border-orange-200 rounded-full text-sm font-semibold text-orange-600">Birthday decoration in Bangalore</Link>
          </div>
        </div>
      </section>
    </>
  );
}
