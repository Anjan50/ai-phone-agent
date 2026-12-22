import type { Metadata } from "next";
import { brand, legal } from "@/lib/brand";

export const metadata: Metadata = { title: "Privacy" };

// Every statement here describes what the app does today. If the app changes, change this page with it.
export default function Page() {
  return (
    <>
      <h1>Privacy</h1>
      <p>
        {brand.name} answers phone calls for restaurants and motels. This page says what we keep about the people who call and the
        owners who use {brand.name}, and how to have it deleted.
      </p>

      <h2>If you called a business that uses {brand.name}</h2>
      <p>The business you called decides how your information is used. We store it for them. For each call we keep:</p>
      <ul>
        <li>your phone number, if your phone shows it, and when you called</li>
        <li>what was said, as text, and a one-line summary</li>
        <li>a sound recording, unless the business has turned recording off</li>
        <li>your name, and the details of any booking, order or message you leave</li>
        <li>notes the business writes, such as a favourite table</li>
      </ul>
      <p>Never say a card number on the call. The assistant doesn&apos;t take payments.</p>

      <h2>If you own or run a business</h2>
      <p>We keep your name, your email, a scrambled copy of your password that can&apos;t be read back, and what you enter about your business.</p>

      <h2>What we use it for</h2>
      <ul>
        <li>to answer the call, take bookings, orders and messages, and pass them to the business</li>
        <li>to recognise you when you call the same business again</li>
        <li>to find and fix faults</li>
      </ul>
      <p>We don&apos;t sell it, use it for advertising, or make marketing calls. One business can&apos;t see another&apos;s callers.</p>

      <h2>Who else handles it</h2>
      <p>To run a call, we send parts of it to companies that work for us:</p>
      <ul>
        <li>a phone company, which carries calls and texts</li>
        <li>a speech company, which turns speech into text and text into speech</li>
        <li>an AI company, whose model decides what to say next</li>
        <li>a hosting company, which stores the data in the United States</li>
      </ul>
      <p>Ask us for the current names{legal.email && <> at <a href={`mailto:${legal.email}`}>{legal.email}</a></>}. We may also have to share information if the law requires it.</p>

      <h2>How long we keep it</h2>
      <p>
        The business chooses how long recordings and transcripts are kept, and they are then deleted automatically. If it sets no limit, they stay until it deletes them. So do summaries, bookings,
        orders and messages. Backups can hold a deleted item for up to 30 days.
      </p>

      <h2>Seeing or deleting your information</h2>
      <p>
        If you called a business, ask that business. They can delete a call, or everything about you, from their {brand.name} account.
        If you own a business, {legal.email ? <>write to <a href={`mailto:${legal.email}`}>{legal.email}</a></> : "contact us"}.
        Depending on where you live, the law may give you more rights, and we will follow it.
      </p>

      <h2>Cookies</h2>
      <p>We use one cookie, to keep you signed in. Your browser also remembers display choices, such as dark mode. There is no tracking.</p>

      <h2>Who we are</h2>
      <p>{legal.company || "The company name and address will be added here before launch."}</p>
    </>
  );
}
