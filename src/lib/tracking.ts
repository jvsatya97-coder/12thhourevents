// WhatsApp conversion tracking utility
// Fires to Google Analytics 4 (GA4) and Google Ads on every WA click
//
// HOW TO USE:
//   import { trackWhatsApp } from '@/lib/tracking';
//   trackWhatsApp({ label: 'Hero Book Now', page: 'homepage' });
//
// Or just use the global auto-listener in GoogleTagManager — it catches
// ALL wa.me links automatically even without calling this directly.

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

export interface WATrackParams {
  label?: string;      // e.g. "Hero CTA", "Product Card", "Floating Button"
  page?: string;       // e.g. "homepage", "birthday-decoration", "product"
  productName?: string;// e.g. "Fairy Light Room Decoration"
  city?: string;       // e.g. "Delhi", "Mumbai"
  source?: string;     // e.g. "navbar", "footer", "product-card"
}

export function trackWhatsApp(params: WATrackParams = {}) {
  if (typeof window === 'undefined' || !window.gtag) return;

  const eventData = {
    event_category: 'WhatsApp',
    event_label: params.label ?? 'WhatsApp Click',
    page_location: typeof window !== 'undefined' ? window.location.href : '',
    page_path: typeof window !== 'undefined' ? window.location.pathname : '',
    product_name: params.productName ?? '',
    city: params.city ?? '',
    source: params.source ?? '',
    // Value for Google Ads bidding — treat each WA click as ₹50 lead value
    value: 50,
    currency: 'INR',
  };

  // Fire to GA4 only — NOT as a Google Ads conversion.
  // WA clicks are tracked for analytics but we do NOT want them counted
  // as conversions in Google Ads (that inflates conversion count).
  // Only form submissions (trackLead) count as Google Ads conversions.
  window.gtag('event', 'whatsapp_click', eventData);
}

/**
 * Track a form lead submission — fired when BookingModal form is submitted.
 * This is a higher-intent signal than a WhatsApp click, so Google Ads can
 * optimise bids toward people who actually fill in name + phone.
 */
export interface LeadTrackParams {
  productName?: string;
  city?: string;
  price?: string;
  source?: 'book' | 'enquire';
  phone?: string;   // raw phone — hashed for enhanced conversions
  name?: string;    // used for enhanced conversions
  email?: string;   // used for enhanced conversions
}

export function trackLead(params: LeadTrackParams = {}) {
  if (typeof window === 'undefined' || !window.gtag) return;

  const priceNum = params.price
    ? parseFloat(params.price.replace(/[^0-9.]/g, '')) || 200
    : 200;

  const txId = `form_${Date.now()}`;

  // Enhanced conversion data — Google uses these (hashed server-side) to
  // match this conversion back to the ad click that caused it.
  // Format must match exactly what Google expects for enhanced conversions.
  const enhanced: Record<string, unknown> = {};
  if (params.phone) {
    const digits = params.phone.replace(/\D/g, '').slice(-10);
    enhanced.phone_number = `+91${digits}`;
  }
  if (params.name) {
    const parts = params.name.trim().split(/\s+/);
    enhanced.first_name = parts[0] ?? '';
    if (parts.length > 1) enhanced.last_name = parts.slice(1).join(' ');
  }
  if (params.email) enhanced.email = params.email.trim().toLowerCase();
  enhanced.address = { country: 'IN' }; // helps Google match even without full address

  // Set enhanced conversion user data before firing the conversion event
  // gtag('set') persists for all subsequent gtag() calls in this page load
  window.gtag('set', 'user_data', enhanced);

  const eventData = {
    event_category: 'Lead',
    event_label: params.source === 'enquire' ? 'Enquiry Form' : 'Booking Form',
    product_name: params.productName ?? '',
    city: params.city ?? '',
    value: priceNum,
    currency: 'INR',
  };

  // GA4 — generate_lead is a recommended GA4 event
  window.gtag('event', 'generate_lead', eventData);

  // Google Ads conversion — form submit (separate from WA click conversion)
  window.gtag('event', 'conversion', {
    send_to: 'AW-18600717171/0u-xCPjsx8EdEPPWwaVF',
    value: priceNum,
    currency: 'INR',
    transaction_id: txId,
  });

  // Meta Pixel (if loaded)
  if (typeof window !== 'undefined' && (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq) {
    const fbq = (window as unknown as { fbq: (...a: unknown[]) => void }).fbq;
    fbq('track', 'Lead', {
      content_name: params.productName,
      content_category: params.source === 'enquire' ? 'enquiry' : 'booking',
      value: priceNum,
      currency: 'INR',
    });
  }
}

// Auto-track all wa.me link clicks on the page
// Called once from GoogleTagManager component on mount
export function initWhatsAppAutoTracking() {
  if (typeof document === 'undefined') return;

  document.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest('a');
    if (!target) return;

    const href = target.getAttribute('href') ?? '';
    if (!href.includes('wa.me')) return;

    // Extract label from button text or aria-label
    const label = target.innerText?.trim().slice(0, 60)
      || target.getAttribute('aria-label')
      || 'WhatsApp Link';

    trackWhatsApp({
      label,
      page: window.location.pathname,
      source: 'auto-tracked',
    });
  });
}
