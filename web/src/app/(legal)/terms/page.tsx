import type { Metadata } from "next";
import Link from "next/link";
import { brand, legal } from "@/lib/brand";

export const metadata: Metadata = { title: "Terms" };

export default function Page() {
  return (
    <>
      <h1>Terms</h1>
      <p>These terms are between {legal.company || "the company that runs this service"} and the business that uses {brand.name}.</p>

      <h2>What {brand.name} does</h2>
      <p>
        It answers calls that you forward to it, using what you have written about your business. It can take bookings, pickup orders and
        messages, and pass callers to your staff.
      </p>

      <h2>It can make mistakes</h2>
      <p>
        The assistant is software. It can mishear a caller or get something wrong. Check important bookings and orders, keep your
        information up to date, and always give callers a way to reach a person.
      </p>
      <p>It is not for emergencies. Callers with an emergency should dial 911.</p>

      <h2>Your part</h2>
      <ul>
        <li>Follow the law on recording calls, and on telling callers that they are talking to an AI. It differs between states. {brand.name} gives you both notices, and you choose whether to use them.</li>
        <li>Only enter information that is true and that you are allowed to share.</li>
        <li>Answer callers who ask to see or delete their information. You can delete it in the app.</li>
        <li>Keep your password to yourself, and tell us if someone else has it.</li>
        <li>Don&apos;t use {brand.name} to mislead people or for marketing calls.</li>
      </ul>

      <h2>Your data</h2>
      <p>What you enter, and what your callers say, is yours. We use it to run the service, as the <Link href="/privacy">privacy page</Link> explains.</p>

      <h2>Price, ending the service and liability</h2>
      <p>These parts depend on your plan and your state. They will be written with a lawyer before launch.</p>
    </>
  );
}
