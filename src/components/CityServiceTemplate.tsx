'use client';
import Link from 'next/link';
import ProductGrid from '@/components/ProductGrid';
import ProductGridServer from '@/components/ProductGridServer';
import CategoryBar from '@/components/CategoryBar';
import { SERVICES, DOMAIN } from '@/lib/config';
import { type Product, sortProductsFeatured } from '@/lib/products';
import { CITY_CONTENT } from '@/lib/cityContent';

interface Props {
  cat: string; serviceName: string; serviceSlug: string; emoji: string;
  citySlug: string; cityName: string;
  initialProducts?: Product[];
}

const ACTIVITIES_FAQS = [
  { q: 'What kids activities do you offer?', a: 'We offer magicians, face painters, tattoo artists, balloon modelers, caricature artists, craft activity hosts and kids party entertainers. All performers are professional, experienced with children and punctual.' },
  { q: 'How much do kids activities cost?', a: 'Packages start from ₹1,499. Prices vary by activity type and duration. All prices are inclusive — no hidden charges. WhatsApp us for a free quote!' },
  { q: 'Can I book a magician for a birthday party same day?', a: 'Yes! Same-day bookings are available subject to slot availability. WhatsApp us and we confirm within minutes.' },
  { q: 'Are your performers safe for young children?', a: 'Absolutely. All our performers are verified professionals experienced with children aged 2–15. Face paints and tattoo inks are 100% skin-safe and non-toxic.' },
  { q: 'Can I book multiple activities together?', a: 'Yes! You can combine magician + face painting + balloon modeling for a full entertainment package. WhatsApp us and we will customise a package for your event.' },
  { q: 'What is the booking process?', a: 'Browse packages → WhatsApp us your preferred activity, date and venue → Confirm payment → Performer arrives at your venue on time. Done in under 10 minutes!' },
];

// Service-specific FAQ sets — keyed by serviceSlug.
// City pages with these slugs get richer, intent-matched FAQs instead of the generic default.
const SERVICE_FAQS: Record<string, { q: string; a: string }[]> = {
  'anniversary-decoration': [
    { q: 'How much does anniversary decoration cost?', a: 'Anniversary decoration starts from ₹1,499. We have packages from simple balloon setups to premium rose petal + fairy light + candle setups for all budgets.' },
    { q: 'Can you do a surprise anniversary decoration?', a: 'Yes! We specialise in surprise setups. Coordinate with us secretly and we will set up while your partner is away — then invite them in.' },
    { q: 'Do you set up at hotels for anniversaries?', a: 'Yes, we coordinate with hotels directly and set up your anniversary decoration before you arrive.' },
    { q: 'Can I book same-day anniversary decoration?', a: 'Yes! Same-day setups are available. WhatsApp us and we confirm availability within minutes.' },
    { q: 'What is included in anniversary decoration?', a: 'Our packages include balloon setups, rose petals, fairy lights, candles, heart decorations, foil balloons and more. See each listing for exact inclusions.' },
    { q: 'What is the booking process?', a: 'Browse packages → WhatsApp us your venue and date → Confirm payment → We arrive and set up. Done in under 10 minutes.' },
  ],
  'birthday-decoration': [
    { q: 'How much does birthday decoration cost?', a: 'Birthday decoration starts from ₹1,499. We have packages from simple balloon setups to full theme decorations for all budgets.' },
    { q: 'Can I book same-day birthday decoration?', a: 'Yes! Same-day birthday decoration setups are available. WhatsApp us and we confirm availability in minutes.' },
    { q: 'What is included in birthday decoration?', a: 'Packages typically include balloons, banners, foil balloons, LED fairy lights and more. Each listing shows exact inclusions.' },
    { q: 'Do you set up at home?', a: 'Yes, we set up at homes, hotels, banquet halls and offices anywhere in our service cities.' },
    { q: 'How long does the setup take?', a: 'Most setups take 45–90 minutes depending on the package. We arrive at your preferred time and complete the setup before your event starts.' },
    { q: 'What is the booking process?', a: 'Browse packages → WhatsApp us your preferred package and date → Confirm payment → We set up at your venue. Done in under 10 minutes.' },
  ],
  'baby-shower': [
    { q: 'How much does baby shower decoration cost?', a: 'Baby shower decoration starts from ₹1,499. We have packages for gender reveal themes, floral setups and balloon arrangements for all budgets.' },
    { q: 'Do you do gender reveal setups?', a: 'Yes! We offer gender reveal themes with blue/pink balloon bursts, smoke cannons and floral setups. WhatsApp us for custom options.' },
    { q: 'Can I book same-day baby shower decoration?', a: 'Yes, same-day setups are available subject to slot availability. WhatsApp us and we confirm within minutes.' },
    { q: 'What is included in baby shower decoration?', a: 'Packages include balloon setups, floral arrangements, themed banners, fairy lights and gender-specific décor. See each listing for exact items.' },
    { q: 'Do you set up at home and banquet halls?', a: 'Yes, we set up at homes, hotels, banquet halls, restaurants and any venue in our service cities.' },
    { q: 'What is the booking process?', a: 'Browse packages → WhatsApp us your venue and date → Confirm payment → We set up before the event. Done in under 10 minutes.' },
  ],
  'bachelorette-party': [
    { q: 'How much does bachelorette party decoration cost?', a: 'Bachelorette party decoration starts from ₹1,499. We have packages from fun balloon setups to premium neon sign + floral setups.' },
    { q: 'Do you have bride-to-be themes?', a: 'Yes! Our bachelorette packages include bride-to-be banners, neon signs, balloon arches, floral setups, and pink & gold themes.' },
    { q: 'Can I book same-day bachelorette decoration?', a: 'Yes, same-day setups are available. WhatsApp us and we confirm in minutes.' },
    { q: 'Do you set up at home and hotel rooms?', a: 'Yes, we set up at homes, hotel rooms, farmhouses and any party venue in our service cities.' },
    { q: 'What is included in bachelorette decoration?', a: 'Depending on the package: bride-to-be banners, neon signs, balloon arches, rose petals, fairy lights and more. See each listing for exact inclusions.' },
    { q: 'What is the booking process?', a: 'Browse packages → WhatsApp us your venue and date → Confirm payment → We set up before you arrive. Done in under 10 minutes.' },
  ],
};

const CITY_FAQS: Record<string, { q: string; a: string }[]> = {
  default: [
    { q: 'How much does decoration cost?', a: 'Packages start from ₹1,499. Prices vary by package and city. All prices shown are inclusive of setup charges — no hidden fees.' },
    { q: 'Can I book same-day decoration?', a: 'Yes! We offer same-day setup subject to slot availability. WhatsApp us and we confirm within minutes.' },
    { q: 'Do you set up at home?', a: 'Yes, we set up at homes, hotels, banquet halls, offices and any venue across all our service cities.' },
    { q: 'What is the booking process?', a: 'Browse packages → WhatsApp us your preferred package and date → Confirm payment → We set up at your venue. Done in under 10 minutes.' },
  ],
};

const ACTIVITY_TYPES = [
  { emoji: '🎩', name: 'Magician', desc: 'Magic shows, card tricks & illusions kids love' },
  { emoji: '🎨', name: 'Face Painting', desc: 'Safe, non-toxic face paint for all ages' },
  { emoji: '🖊️', name: 'Tattoo Artist', desc: 'Fun temporary tattoos — skin-safe & colourful' },
  { emoji: '🎈', name: 'Balloon Modeling', desc: 'Balloon animals, swords, flowers & more' },
  { emoji: '🖼️', name: 'Caricature Artist', desc: 'Funny portrait sketches kids take home' },
  { emoji: '✂️', name: 'Craft Activities', desc: 'DIY craft kits, painting & creative fun' },
];

export default function CityServiceTemplate({ cat, serviceName, serviceSlug, emoji, citySlug, cityName, initialProducts }: Props) {
  const isActivities = cat === 'act-artists';
  // Priority: 1) activity-specific FAQs 2) service-specific FAQs 3) city+service custom 4) default
  const baseFaqs = isActivities
    ? ACTIVITIES_FAQS
    : (SERVICE_FAQS[serviceSlug] || CITY_FAQS[`${serviceSlug}-${citySlug}`] || CITY_FAQS.default);
  const local = CITY_CONTENT[citySlug];
  const faqs = local ? [...local.faqs, ...baseFaqs] : baseFaqs;
  // Sort server-rendered products so pinned items appear first (same order as client grid)
  const sortedInitial = initialProducts ? sortProductsFeatured(initialProducts, citySlug, cat) : undefined;
  const pageUrl = `${DOMAIN}/${serviceSlug}-${citySlug}`;

  const schemaLocalBusiness = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "name": `12th Hour Events — ${serviceName} in ${cityName}`,
    "@id": pageUrl,
    "url": pageUrl,
    "telephone": "+918073552837",
    "description": `Professional ${serviceName.toLowerCase()} services in ${cityName}. Same-day setup available, transparent pricing, WhatsApp booking.`,
    "areaServed": { "@type": "City", "name": cityName },
    "priceRange": "₹1499 - ₹25000",
    "openingHoursSpecification": {
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
      "opens": "08:00",
      "closes": "22:00"
    }
  };

  const schemaFAQ = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqs.map(f => ({
      "@type": "Question",
      "name": f.q,
      "acceptedAnswer": { "@type": "Answer", "text": f.a }
    }))
  };

  const schemaBreadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": DOMAIN },
      { "@type": "ListItem", "position": 2, "name": serviceName, "item": `${DOMAIN}/${serviceSlug}` },
      { "@type": "ListItem", "position": 3, "name": `${serviceName} in ${cityName}`, "item": pageUrl },
    ]
  };

  return (
    <div>
      {/* Structured Data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaLocalBusiness) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaFAQ) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaBreadcrumb) }} />

      {/* Hero */}
      {isActivities ? (
        /* Activities hero — uses the branded banner image with a dark overlay */
        <section
          className="text-white py-14 relative overflow-hidden"
          style={{
            backgroundImage: 'url(/activities-banner.webp)',
            backgroundSize: 'cover',
            backgroundPosition: 'center top',
          }}
        >
          {/* Dark overlay so text stays readable over the colourful photo */}
          <div className="absolute inset-0 bg-black/55" />
          <div className="relative z-10 max-w-4xl mx-auto px-4 text-center">
            <nav className="text-xs text-gray-300 mb-4" aria-label="Breadcrumb">
              <Link href="/" className="hover:text-white">Home</Link>
              <span className="mx-1">›</span>
              <Link href={`/${serviceSlug}`} className="hover:text-white">{serviceName}</Link>
              <span className="mx-1">›</span>
              <span className="text-gray-200">{cityName}</span>
            </nav>
            <div className="text-5xl mb-3">{emoji}</div>
            <h1 className="text-3xl md:text-5xl font-extrabold mb-3 drop-shadow-lg">
              Kids Party Entertainment in {cityName}
            </h1>
            <p className="text-gray-200 text-lg mb-2 drop-shadow">
              Magicians, face painters, tattoo artists &amp; balloon modelers in {cityName} — book for your kid&apos;s birthday party!
            </p>
            <p className="text-yellow-300 text-sm font-semibold mb-6">⚡ Packages from ₹1,499 · Same-day setup · WhatsApp booking</p>
            <div className="flex flex-wrap gap-2 justify-center mb-6">
              {['🎩 Magician', '🎨 Face Painting', '🖊️ Tattoos', '🎈 Balloon Modeling', '🖼️ Caricature', '✂️ Craft'].map(a => (
                <span key={a} className="bg-white/20 border border-white/30 rounded-full px-3 py-1 text-sm font-medium backdrop-blur-sm">{a}</span>
              ))}
            </div>
            <a
              href={`https://wa.me/918073552837?text=Hi! I want to book kids party entertainment in ${cityName}. Can you help?`}
              target="_blank" rel="noopener noreferrer" className="btn-pink px-8 py-3">
              📲 Book Kids Entertainment — WhatsApp
            </a>
          </div>
        </section>
      ) : (
        <section className="hero-bg text-white py-14 relative">
          <div className="relative z-10 max-w-4xl mx-auto px-4 text-center">
            {/* Breadcrumb visible */}
            <nav className="text-xs text-gray-400 mb-4" aria-label="Breadcrumb">
              <Link href="/" className="hover:text-white">Home</Link>
              <span className="mx-1">›</span>
              <Link href={`/${serviceSlug}`} className="hover:text-white">{serviceName}</Link>
              <span className="mx-1">›</span>
              <span className="text-gray-200">{cityName}</span>
            </nav>
            <div className="text-5xl mb-3">{emoji}</div>
            <h1 className="text-3xl md:text-5xl font-extrabold mb-3">
              {serviceName} in {cityName}
            </h1>
            <p className="text-gray-300 text-lg mb-2">
              Premium {serviceName.toLowerCase()} in {cityName} — same-day setup, transparent pricing, WhatsApp booking!
            </p>
            <p className="text-orange-300 text-sm font-semibold mb-6">⚡ Packages from ₹1,499 · Same-day setup · WhatsApp booking</p>
            <a
              href="https://wa.me/918073552837"
              target="_blank" rel="noopener noreferrer" className="btn-pink px-8 py-3">
              📲 Book in {cityName} — WhatsApp
            </a>
          </div>
        </section>
      )}

      {/* Activity types grid — only for activities pages */}
      {isActivities && (
        <section className="py-10 bg-white">
          <div className="max-w-4xl mx-auto px-4">
            <h2 className="text-2xl font-extrabold text-center text-gray-800 mb-2">What We Offer in {cityName}</h2>
            <p className="text-center text-sm text-gray-500 mb-7">Professional kids entertainers for birthday parties & events</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {ACTIVITY_TYPES.map(a => (
                <div key={a.name} className="bg-orange-50 border border-orange-100 rounded-2xl p-4 text-center hover:shadow-md transition">
                  <div className="text-3xl mb-2">{a.emoji}</div>
                  <div className="font-bold text-gray-800 text-sm mb-1">{a.name}</div>
                  <div className="text-xs text-gray-500">{a.desc}</div>
                </div>
              ))}
            </div>
            <div className="text-center mt-7">
              <a href={`https://wa.me/918073552837?text=Hi! I want to book kids activities in ${cityName}. Can you tell me more?`}
                target="_blank" rel="noopener noreferrer"
                className="btn-wa px-8 py-3 inline-flex items-center gap-2">
                💬 Get Free Quote on WhatsApp
              </a>
            </div>
          </div>
        </section>
      )}

      <CategoryBar />

      {/* Products — server-rendered for SEO + interactive client grid for users */}
      <section className="py-14 max-w-screen-2xl mx-auto px-4">
        <h2 className="section-title">{serviceName} <span className="grad-text">Packages in {cityName}</span></h2>
        <p className="section-sub">All prices shown for {cityName} · inclusive of setup</p>
        {/* Server grid: indexed by Google, hidden once JS loads */}
        {sortedInitial && sortedInitial.length > 0 && (
          <ProductGridServer products={sortedInitial} city={citySlug} citySlug={citySlug} />
        )}
        {/* Interactive grid: sorting, filtering, city prices */}
        <ProductGrid cat={cat} showFilters={true} initialProducts={sortedInitial} />
      </section>

      {/* Local details — unique per city (areas, venues, nearby cities) */}
      {local && (
        <section className="py-10 bg-white">
          <div className="max-w-4xl mx-auto px-4">
            <h2 className="text-2xl font-extrabold text-gray-800 mb-3">{serviceName} in {cityName}: what to know</h2>
            <p className="text-gray-600 leading-relaxed mb-6">{local.intro}</p>
            <h3 className="font-bold text-gray-800 mb-2">Areas we set up in {cityName}</h3>
            <div className="flex flex-wrap gap-2 mb-6">
              {local.areas.map(a => (
                <span key={a} className="bg-orange-50 border border-orange-100 text-gray-700 rounded-full px-3 py-1 text-sm">{a}</span>
              ))}
            </div>
            <div className={`grid gap-4 mb-6 ${local.venues.length > 3 ? 'md:grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-3'}`}>
              {local.venues.map(v => (
                <div key={v.title} className="border border-gray-100 rounded-2xl p-4">
                  <div className="font-bold text-gray-800 text-sm mb-1">{v.title}</div>
                  <p className="text-xs text-gray-500 leading-relaxed">{v.text}</p>
                </div>
              ))}
            </div>
            {local.nearby.length > 0 && (
              <p className="text-sm text-gray-600">
                Also available nearby:{' '}
                {local.nearby.map((n, i) => (
                  <span key={n.slug}>
                    <Link href={`/${serviceSlug}-${n.slug}`} className="text-orange-600 font-semibold hover:underline">{serviceName} in {n.name}</Link>
                    {i < local.nearby.length - 1 ? ' · ' : ''}
                  </span>
                ))}
              </p>
            )}
          </div>
        </section>
      )}

      {/* FAQ — great for SEO */}
      <section className="py-10 bg-gray-50">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-2xl font-extrabold text-gray-800 mb-6 text-center">
            FAQs — {serviceName} in {cityName}
          </h2>
          <div className="space-y-4">
            {faqs.map((faq, i) => (
              <details key={i} className="bg-white rounded-2xl border border-gray-100 shadow-sm group">
                <summary className="px-5 py-4 font-semibold text-gray-800 cursor-pointer list-none flex justify-between items-center">
                  {faq.q}
                  <span className="text-orange-500 group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <p className="px-5 pb-4 text-sm text-gray-600 leading-relaxed">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Internal linking — other services in city */}
      <section className="py-10 bg-white">
        <div className="max-w-screen-2xl mx-auto px-4">
          <h2 className="text-xl font-bold text-center mb-2 text-gray-800">More Services in {cityName}</h2>
          <p className="text-center text-sm text-gray-500 mb-5">We do it all — explore our full range</p>
          <div className="flex flex-wrap justify-center gap-3">
            {SERVICES.filter(s => s.slug !== serviceSlug && s.slug !== 'addons').map(s => (
              <Link key={s.slug} href={`/${s.slug}-${citySlug}`}
                className="px-4 py-2 bg-white border border-gray-200 rounded-full text-sm font-medium hover:border-orange-300 hover:text-orange-600 transition text-gray-700">
                {s.emoji} {s.name} in {cityName}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-14 hero-bg text-white">
        <div className="max-w-2xl mx-auto px-4 text-center relative z-10">
          <h2 className="text-3xl font-extrabold mb-3">
            {isActivities ? `Book Kids Entertainment in ${cityName} 🎉` : `Ready to Book ${serviceName} in ${cityName}? ${emoji}`}
          </h2>
          <p className="text-gray-300 mb-2">
            {isActivities
              ? `Magicians, face painters, tattoo artists & balloon modelers available today.`
              : `Same-day slots available. Free quote in 2 minutes via WhatsApp.`}
          </p>
          {isActivities && <p className="text-orange-300 text-sm mb-6">⚡ Same-day available · Free quote · Reply in 2 mins</p>}
          {!isActivities && <div className="mb-6" />}
          <a
            href={isActivities
              ? `https://wa.me/918073552837?text=Hi! I want to book kids party entertainment in ${cityName}. Can you help?`
              : 'https://wa.me/918073552837'}
            target="_blank" rel="noopener noreferrer" className="btn-pink px-8 py-3">
            📲 WhatsApp Us Now
          </a>
        </div>
      </section>
    </div>
  );
}
