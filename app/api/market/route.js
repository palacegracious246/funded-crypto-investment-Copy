
export const revalidate = 60;

export async function GET() {
  try {
    const apiKey = process.env.COINGECKO_DEMO_API_KEY;

    if (!apiKey) {
      return Response.json(
        { error: "Market API key is not configured." },
        { status: 500 }
      );
    }

    const response = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether,usd-coin&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true",
      {
        headers: {
          "x-cg-demo-api-key": apiKey,
        },
        next: { revalidate: 60 },
      }
    );

    if (!response.ok) {
      return Response.json(
        { error: "Unable to retrieve market prices." },
        { status: response.status }
      );
    }

    const data = await response.json();

    return Response.json({
      BTC: data.bitcoin,
      ETH: data.ethereum,
      USDT: data.tether,
      USDC: data["usd-coin"],
    });
  } catch {
    return Response.json(
      { error: "Market data service is temporarily unavailable." },
      { status: 500 }
    );
  }
}
