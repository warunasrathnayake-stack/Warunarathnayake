import { Section } from "../../../components/pages";
import { sectionKeys, words } from "../../../lib/locale";

export const dynamicParams = false;
export function generateStaticParams() {
  return sectionKeys.map(section => ({ section }));
}

export async function generateMetadata({ params }) {
  const { section } = await params;
  return { title: words.en[section] };
}

export default function Page({ params, searchParams }) {
  return <Section language="en" params={params} searchParams={searchParams} />;
}
