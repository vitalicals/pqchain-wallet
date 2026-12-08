export interface TransferRecord {
  id: string;
  blockHeight: number;
  from: string;
  to: string;
  amount: string;
  timestamp?: string;
}

/**
 * Query account transfer history from the pqchain SubQuery GraphQL endpoint.
 */
export async function fetchAccountTransfers(
  graphqlUrl: string,
  ss58: string,
  accountHex: string
): Promise<TransferRecord[]> {
  const query = `
    query AccountTransfers($a1: String!, $a2: String!) {
      transfers(
        first: 30
        orderBy: BLOCK_HEIGHT_DESC
        filter: {
          or: [
            { from: { in: [$a1, $a2] } }
            { to: { in: [$a1, $a2] } }
          ]
        }
      ) {
        nodes {
          id
          blockHeight
          from
          to
          amount
          timestamp
        }
      }
    }
  `;

  const res = await fetch(graphqlUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { a1: ss58, a2: accountHex } }),
  });
  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  return (json.data?.transfers?.nodes ?? []) as TransferRecord[];
}
