import type { Metadata } from 'next';
import { appStoreReview } from '@/lib/app-store-listing';
import { ReviewForm } from './review-form';

export const metadata: Metadata = {
  title: { absolute: 'Review The Squad' },
  description: 'Tell the people who build The Squad about a specific experience using the app with your team, school or league.',
  alternates: { canonical: 'https://www.thesquad.pro/review' },
};

export default function ReviewPage() {
  return <main className="mx-auto max-w-xl px-6 py-14">
    <h1 className="text-4xl font-bold tracking-tight">Review The Squad</h1>
    <p className="my-5">Think of the last time you used The Squad. What were you trying to do? What worked well, and what could be easier?</p>
    <section className="mb-8 space-y-3">
      <h2 className="text-xl font-bold">Review the iPhone app publicly</h2>
      <p>If you use The Squad on iPhone, share your experience with other teams on Apple’s App Store.</p>
      <a className="inline-flex min-h-11 items-center font-semibold underline" href={appStoreReview}>Write an App Store review</a>
    </section>
    <h2 className="mb-3 text-xl font-bold">Send feedback privately</h2>
    <ReviewForm />
  </main>;
}
