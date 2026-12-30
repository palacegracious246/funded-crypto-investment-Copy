
const assets = [
  { symbol: "BTC", name: "Bitcoin", description: "Digital asset" },
  { symbol: "ETH", name: "Ethereum", description: "Blockchain asset" },
  { symbol: "USDT", name: "Tether", description: "Stablecoin" },
  { symbol: "USDC", name: "USD Coin", description: "Stablecoin" }
];

export default function Home() {
  return (
    <main className="site">
      <nav className="navbar">
        <a className="brand" href="/">
          <span className="brand-icon">F</span>
          FUNDED <span>CRYPTO</span>
        </a>
        <div className="nav-links">
          <a href="#markets">Markets</a>
          <a href="#about">About</a>
          <a href="#account">Account</a>
        </div>
        <a className="nav-button" href="#demo">View Demo</a>
      </nav>

      <section className="hero">
        <div className="hero-content">
          <div className="eyebrow">DIGITAL ASSET ACCOUNT PLATFORM</div>
          <h1>Your gateway to the world of <span>digital assets.</span></h1>
          <p>
            Explore a modern crypto account experience.
            View supported assets, learn about digital markets,
            and manage your account through one simple interface.
          </p>
          <div className="hero-actions">
            <a className="primary-button" href="#demo">Explore Demo</a>
            <a className="secondary-button" href="#markets">Explore Assets</a>
          </div>
          <p className="small-note">
            Demo preview · No real deposits or withdrawals enabled
          </p>
        </div>
        <div className="hero-panel">
          <div className="panel-top">
            <span>ACCOUNT PREVIEW</span>
            <span className="demo-tag">DEMO</span>
          </div>
          <div className="balance-label">Sample account balance</div>
          <div className="balance">$10,000.00</div>
          <div className="balance-sub">Illustrative value only</div>
          <div className="panel-divider" />
          <div className="asset-row">
            <span>USDT</span><strong>4,000.00</strong>
          </div>
          <div className="asset-row">
            <span>BTC</span><strong>0.025 BTC</strong>
          </div>
          <div className="asset-row">
            <span>ETH</span><strong>1.20 ETH</strong>
          </div>
          <div className="asset-row">
            <span>USDC</span><strong>2,000.00</strong>
          </div>
          <p className="panel-disclaimer">
            All figures are fictional demonstration data.
          </p>
        </div>
      </section>

      <section className="markets" id="markets">
        <div className="section-heading">
          <div className="eyebrow">SUPPORTED ASSETS</div>
          <h2>Explore digital assets</h2>
          <p>Discover the assets featured in our platform preview.</p>
        </div>
        <div className="asset-grid">
          {assets.map((asset) => (
            <div className="asset-card" key={asset.symbol}>
              <div className="coin-icon">{asset.symbol.slice(0, 1)}</div>
              <div>
                <h3>{asset.name}</h3>
                <p>{asset.symbol} · {asset.description}</p>
              </div>
              <span className="asset-arrow">↗</span>
            </div>
          ))}
        </div>
      </section>

      <section className="about" id="about">
        <div className="eyebrow">BUILT FOR CLARITY</div>
        <h2>A simpler way to explore your crypto account.</h2>
        <p>
          Our planned account experience brings account access,
          asset information, and transaction request tracking
          together in one organized dashboard.
        </p>
      </section>

      <section className="account-section" id="demo">
        <div className="eyebrow">DEMONSTRATION ACCESS</div>
        <h2>Explore the platform preview.</h2>
        <p>This public website is an informational demonstration only. Customer registration, deposits, withdrawals, trading, and investment services are not available. Administrator access is restricted to authorized personnel.</p>
        <span className="coming-soon">DEMO ONLY · NO CUSTOMER FUNDS ACCEPTED</span>
      </section>

      <footer>
        <a className="brand" href="/">
          <span className="brand-icon">F</span>
          FUNDED <span>CRYPTO</span>
        </a>
        <p>© 2026 Funded Crypto Investment. All rights reserved.</p>
        <p className="footer-note">
          Digital assets involve risk. This preview does not accept funds,
          execute trades, or promise investment returns.
        </p>
      </footer>
    </main>
  );
}
