// City-specific copy for the highest-traffic city pages. Keeps each city page genuinely different
// (areas, venue types, local FAQs, nearby-city links) instead of one template with the city name swapped.
// Edit freely: remove any area you do not actually serve.

export interface CityContent {
  intro: string;                 // opens with the city; appended after "{service} in {city}:"
  areas: string[];               // localities shown as chips
  venues: { title: string; text: string }[];
  nearby: { slug: string; name: string }[]; // sibling city pages to link to
  faqs: { q: string; a: string }[];
}

export const CITY_CONTENT: Record<string, CityContent> = {
  delhi: {
    intro:
      'Delhi families celebrate big, and our team sets up across the capital for home parties, farmhouse functions and banquet halls. Tell us the venue, the date and your budget on WhatsApp and we will suggest the package that fits it.',
    areas: ['Dwarka', 'Rohini', 'Pitampura', 'Janakpuri', 'Vasant Kunj', 'Saket', 'Greater Kailash', 'Lajpat Nagar', 'Mayur Vihar', 'Laxmi Nagar', 'Punjabi Bagh', 'Karol Bagh'],
    venues: [
      { title: 'Homes and apartments', text: 'Living-room and terrace setups for birthdays, anniversaries and baby showers, done around your guest timings.' },
      { title: 'Farmhouses and banquet halls', text: 'Larger backdrops and entrance decor. Share the hall booking time so we can plan the setup window.' },
      { title: 'Society community halls', text: 'We coordinate entry timings with your RWA or guard room so setup is ready before guests arrive.' },
    ],
    nearby: [
      { slug: 'noida', name: 'Noida' }, { slug: 'gurgaon', name: 'Gurgaon' },
      { slug: 'ghaziabad', name: 'Ghaziabad' }, { slug: 'faridabad', name: 'Faridabad' },
    ],
    faqs: [
      { q: 'Which areas of Delhi do you cover?', a: 'We set up across Delhi, including Dwarka, Rohini, Pitampura, Janakpuri, Vasant Kunj, Saket, Greater Kailash, Lajpat Nagar, Mayur Vihar and more. WhatsApp your locality and we confirm availability.' },
      { q: 'Do you decorate at farmhouses and banquet halls in Delhi?', a: 'Yes. Share the venue, the hall booking time and when guests arrive, and we plan the setup so it is ready before the event starts.' },
      { q: 'Do you also serve Noida, Gurgaon, Ghaziabad and Faridabad?', a: 'Yes, each of these has its own page with city pricing. Choose your city from the links on this page or message us your location.' },
    ],
  },
  bangalore: {
    intro:
      'Bangalore parties are often in apartment communities, villas and cafes, and we plan the setup around each venue\'s rules and your guest timings. Browse the premium themes below or message us on WhatsApp with your date, area and budget.',
    areas: ['Whitefield', 'Koramangala', 'HSR Layout', 'Indiranagar', 'Marathahalli', 'Bellandur', 'Sarjapur Road', 'Electronic City', 'JP Nagar', 'Jayanagar', 'BTM Layout', 'Hebbal', 'Yelahanka'],
    venues: [
      { title: 'Apartment clubhouses and party halls', text: 'Most gated communities need vendor entry approval. Send us your community name and block and we will plan the timing with you.' },
      { title: 'Villas, homes and terraces', text: 'Backdrops, balloon arches and light setups fitted to the space you have.' },
      { title: 'Banquet halls and hotels', text: 'Stage backdrops, entrance decor and table styling. Share the hall booking time and the venue\'s decoration rules so setup is ready before guests arrive.' },
      { title: 'Cafes, restaurants and rooftops', text: 'Smaller, tidy setups that follow the venue\'s access hours. Tell us if the cafe allows balloons, banners or fairy lights.' },
    ],
    nearby: [],
    faqs: [
      { q: 'Which areas of Bangalore do you cover?', a: 'We set up across Bangalore, including Whitefield, Koramangala, HSR Layout, Indiranagar, Marathahalli, Bellandur, Sarjapur Road, Electronic City, JP Nagar and Jayanagar. WhatsApp your area and we confirm.' },
      { q: 'Can you decorate inside apartment clubhouses and gated communities?', a: 'Yes. Many communities need approval for outside vendors, so share your community name, block and the society\'s timing rules and we arrange entry in advance.' },
      { q: 'Do you decorate at banquet halls, hotels and cafes in Bangalore?', a: 'Yes. For banquet halls and hotels, share the hall booking time and the venue\'s decoration rules. For cafes and restaurants, tell us the cafe name and its access hours, since many allow only a short setup window, and we plan a tidy setup that fits it.' },
      { q: 'Should I book early for weekend parties in Bangalore?', a: 'Weekend slots fill faster, so booking a few days ahead gives you the most choice. Same-day setups are possible when a slot is free; WhatsApp us to check.' },
    ],
  },
  mumbai: {
    intro:
      'Mumbai celebrations often happen in high-rise flats, society halls and compact venues, so our setups are planned around lift access, space and timing. Message us on WhatsApp with your locality, floor and date and we will recommend a package that fits.',
    areas: ['Andheri', 'Bandra', 'Powai', 'Borivali', 'Malad', 'Goregaon', 'Kandivali', 'Mulund', 'Chembur', 'Ghatkopar', 'Dadar', 'Vile Parle'],
    venues: [
      { title: 'High-rise flats', text: 'Compact setups designed for lift and loading rules. Tell us the floor and the building\'s access timings.' },
      { title: 'Society halls and terraces', text: 'Backdrops and balloon decor sized to the hall, with setup planned before your guests arrive.' },
      { title: 'Banquet halls and restaurants', text: 'Entrance and stage decor coordinated with the venue manager.' },
    ],
    nearby: [{ slug: 'thane', name: 'Thane' }],
    faqs: [
      { q: 'Which areas of Mumbai do you cover?', a: 'We set up across Mumbai, including Andheri, Bandra, Powai, Borivali, Malad, Goregaon, Kandivali, Mulund, Chembur, Ghatkopar and Dadar. WhatsApp your locality and we confirm availability.' },
      { q: 'Can you decorate in a high-rise apartment?', a: 'Yes. Tell us the floor, whether the lift can be used for materials, and your society\'s vendor timings, and we plan the setup around them.' },
      { q: 'Do you also serve Thane?', a: 'Yes, Thane has its own page with city pricing. Use the link on this page or message us your location.' },
    ],
  },
};
