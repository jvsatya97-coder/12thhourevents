// Theme landing pages for Bangalore, built from what people actually search ("mermaid theme birthday decoration in bangalore" etc).
// Titles and copy stay generic on purpose (no film or brand names). Products are matched by name from the product sheet.
export interface ThemePage {
  slug: string;
  name: string;          // used in headings: "<name> Birthday Decoration in Bangalore"
  match: RegExp;         // matches product names in the sheet
  intro: string;
  ideas: string[];
  emoji: string;
}

export const THEME_PAGES: ThemePage[] = [
  { slug: 'mermaid-theme', name: 'Mermaid Theme', emoji: '🧜‍♀️', match: /mermaid/i,
    intro: 'Under-the-sea setups in teal, aqua, pearl and coral, built around a backdrop wall with shell and wave details.',
    ideas: ['Teal, aqua and pearl balloon garlands', 'Shell, starfish and wave cut-outs', 'Name or age number on the backdrop', 'Optional table styling and photo corner'] },
  { slug: 'car-theme', name: 'Car Theme', emoji: '🏎️', match: /\bcars?\b|racing|hot ?wheels/i,
    intro: 'Racing and car-themed setups for boys of every age, with chequered patterns, road details and bold colours.',
    ideas: ['Red, black and chequered colour schemes', 'Road and traffic-sign details', 'Number balloons for the birthday age', 'Photo wall at the entrance'] },
  { slug: 'superhero-theme', name: 'Superhero Theme', emoji: '🦸', match: /spider|superhero|avenger|hero/i,
    intro: 'Bold red, blue and black setups for superhero-loving kids, with a backdrop wall, balloon arch and name display.',
    ideas: ['Red and blue balloon arch', 'Comic-style backdrop details', 'Name and age display', 'Optional superhero character visit'] },
  { slug: 'jungle-safari-theme', name: 'Jungle Safari Theme', emoji: '🦁', match: /jungle|safari|animal/i,
    intro: 'Green, gold and earthy setups with animal cut-outs, leaves and balloons. A popular choice for first birthdays.',
    ideas: ['Leaf garlands and green balloon clusters', 'Animal cut-outs on the backdrop', 'Gold and tan accents', 'Matching table and cake corner styling'] },
  { slug: 'football-theme', name: 'Football Theme', emoji: '⚽', match: /football|soccer/i,
    intro: 'Green pitch-inspired setups for football fans, with jersey colours, goal-post details and a name display.',
    ideas: ['Pitch-green and white colour scheme', 'Football balloons and goal-post detail', 'Jersey number as the age display', 'Photo wall for the birthday player'] },
  { slug: 'unicorn-theme', name: 'Unicorn Theme', emoji: '🦄', match: /unicorn/i,
    intro: 'Pastel pink, lilac and gold setups with rainbow balloons and a magical backdrop for little girls.',
    ideas: ['Pastel balloon garland', 'Rainbow and cloud details', 'Gold and white accents', 'Name display on the backdrop'] },
  { slug: 'dinosaur-theme', name: 'Dinosaur Theme', emoji: '🦖', match: /dino/i,
    intro: 'Prehistoric green and earth-tone setups with leaves, dinosaur details and a backdrop wall.',
    ideas: ['Green and brown balloon clusters', 'Leaf and fern details', 'Dinosaur cut-outs and footprints', 'Name and age display'] },
  { slug: 'princess-theme', name: 'Princess Theme', emoji: '👑', match: /princess/i,
    intro: 'Pink, white and gold setups with crowns, soft balloons and a royal backdrop for birthday princesses.',
    ideas: ['Pink and gold balloon arch', 'Crown and castle details', 'Fairy lights behind the backdrop', 'Optional princess character visit'] },
];

export const getThemePage = (slug: string) => THEME_PAGES.find(t => t.slug === slug);
