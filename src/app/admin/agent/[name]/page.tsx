import AgentPageClient from './AgentPageClient';

export async function generateStaticParams() {
  return [
    { name: 'satya' },
    { name: 'mahesh' },
    { name: 'chaitanya' },
  ];
}

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const display = name.charAt(0).toUpperCase() + name.slice(1);
  return { title: `${display} — Agent CRM` };
}

export default async function AgentPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return <AgentPageClient agentParam={name} />;
}
