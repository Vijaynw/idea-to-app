import Head from 'expo-router/head';
import Counter from '../Counter';
import brand from '../brand.json';
import '../website.css';

export default function Website() {
  return (
    <main style={{ background: brand.accent }}>
      <Head>
        <title>{brand.name} — {brand.headline}</title>
        <meta name="description" content={brand.description} />
      </Head>
      <header><span aria-hidden="true">✳</span> {brand.name}</header>
      <section>
        <article>
          <h1>{brand.headline}</h1>
          <p>{brand.description}</p>
          {brand.iosUrl && <a href={brand.iosUrl}>App Store ↗</a>}
          {brand.androidUrl && <a href={brand.androidUrl}>Google Play ↗</a>}
        </article>
        <aside aria-label="Interactive demo"><Counter /></aside>
      </section>
    </main>
  );
}
