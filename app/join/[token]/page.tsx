import { JoinFlow } from "./JoinFlow";

export default async function JoinPage({ params }: PageProps<"/join/[token]">) {
  const { token } = await params;
  return <JoinFlow token={token} />;
}
