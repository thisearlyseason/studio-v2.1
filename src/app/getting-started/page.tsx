import Link from "next/link";
import Image from "next/image";
import BrandLogo from "@/components/BrandLogo";

export const metadata = { title: "Getting Started with The Squad" };

const guides = [
  {
    role: "parent",
    title: "Parent or guardian",
    image: "family",
    alt: "The Family workspace with child profiles",
    steps: [
      "Open the invitation from your coach and sign in with your own account.",
      "Choose Parent to join for yourself. To enroll a child, choose Player (my child) and select their profile.",
      "Make sure each player is on the roster. Ask them to join with their own invitation or enroll their linked profile yourself. Already playing? Use Family Hub → Family connections to link their existing account.",
    ],
  },
  {
    role: "player",
    title: "Player",
    image: "join-review",
    alt: "The team confirmation screen",
    steps: [
      "Open your invitation and sign in. If you are new, create your account and verify your email.",
      "Check the team name and choose Player (myself). If you are under 18, you can enter your parent’s Squad email. They confirm in Family Hub or on their dashboard. Skip this to join now and connect later.",
      "Check the team calendar and open your next game or practice to update your availability.",
    ],
  },
  {
    role: "coach",
    title: "Coach",
    image: "team-code",
    alt: "Team management showing the squad invitation controls",
    steps: [
      "Open Team and check that you have selected the right squad.",
      "Copy the invitation link and share it privately with your players and their families.",
      "Review the roster after families join and post your first team update.",
    ],
  },
];

export default function GettingStartedPage() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <BrandLogo variant="light-background" className="mb-10 h-10 w-36" />
      <h1 className="text-4xl font-black tracking-tight md:text-6xl">
        Getting started
      </h1>
      <p className="my-4 text-lg">
        Choose your role to join your team and get ready for your first
        practice.
      </p>
      <div className="my-8 grid gap-5 lg:grid-cols-3">
        {guides.map((guide) => (
          <section
            key={guide.role}
            className="flex flex-col overflow-hidden rounded-xl border bg-card"
          >
            <Image
              src={`/how-to/screenshots/${guide.image}.webp`}
              alt={guide.alt}
              width={720}
              height={450}
              className="aspect-video w-full bg-muted object-contain"
            />
            <div className="flex flex-1 flex-col gap-4 p-5">
              <h2 className="text-2xl font-bold">{guide.title}</h2>
              <ol className="list-decimal space-y-3 pl-5">
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <Link
                className="mt-auto font-semibold underline"
                href={`/how-to?role=${guide.role}`}
              >
                Open illustrated {guide.role} guide
              </Link>
            </div>
          </section>
        ))}
      </div>
      <h2 className="text-2xl font-bold">Help joining a team</h2>
      <div className="my-4 divide-y">
        {[
          [
            "Already have an account?",
            "Open the invitation and use your existing sign-in, including when joining another team.",
          ],
          [
            "Where is my verification email?",
            "Check the address shown on the verification screen and look in your spam folder. Use Resend Verification for a fresh link. If the address is wrong, use another account to sign in with the address your coach invited.",
          ],
          [
            "Joining as a coach, assistant or team manager?",
            "Open the staff invitation from your team and sign in with the invited account. Accept the invitation, then open Team to check your roster and staff access. Ask the team administrator if a tool you need is missing.",
          ],
          [
            "Managing a school, club, league or nonprofit?",
            "Use your existing organization invitation when you have one. For a new account, choose the description that fits your program. Your account choice alone does not grant access to an existing organization.",
          ],
          [
            "Forgot your password?",
            "Open Sign In and use the password reset option with the email you used to register.",
          ],
          [
            "Invitation no longer works?",
            "Check whether the team is already in your squad switcher. Otherwise, ask your coach for a fresh invitation.",
          ],
          [
            "Your child already appears on the roster?",
            "Ask your coach to confirm the existing profile before adding another.",
          ],
        ].map(([question, answer]) => (
          <details key={question} className="py-3">
            <summary className="cursor-pointer font-semibold">
              {question}
            </summary>
            <p className="mt-2">{answer}</p>
          </details>
        ))}
      </div>
      <Link href="/login" className="mr-6 underline">
        Sign in
      </Link>
      <Link href="/how-to" className="underline">
        Browse all illustrated guides
      </Link>
    </main>
  );
}
