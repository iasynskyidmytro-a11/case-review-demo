import type { Case, ReviewPoint } from "@/lib/api/client";
import { DEMO_CASE_ID } from "@/lib/routes";

export const DEMO_CASE: Case = {
  id: DEMO_CASE_ID,
  clientName: "Demo Joinery Pty Ltd",
  financialYear: 2025,
};

export type ReviewPointFacts = Omit<ReviewPoint, "decision">;

export const REVIEW_POINTS: readonly ReviewPointFacts[] = [
  {
    id: "rp-1",
    title: "Motor vehicle expenses are up 48% on last year",
    finding:
      "The ledger shows $18,450.00 against $12,470.00 last year, and no logbook is on file.",
    figure: { label: "Motor vehicle expenses", amountCents: 1845000 },
    document: {
      name: "General ledger FY2025.xlsx",
      location: 'Sheet "Expenses", row 42',
    },
    suggestion:
      "Ask the client for the logbook before the deduction is claimed.",
  },
  {
    id: "rp-2",
    title: "Superannuation was paid after the due date",
    finding:
      "The June quarter contribution of $3,120.00 left the bank account on 31 July 2025.",
    figure: { label: "Superannuation paid late", amountCents: 312000 },
    document: { name: "Payroll summary June 2025.pdf", location: "Page 3" },
    suggestion: "Treat the late payment as not deductible this year.",
  },
  {
    id: "rp-3",
    title: "A new machine is recorded as a repair",
    finding:
      "An edge bander bought for $14,300.00 is in repairs and maintenance, not in the asset register.",
    figure: { label: "Edge bander", amountCents: 1430000 },
    document: { name: "Invoice 2041.pdf" },
    suggestion: "Move it to the asset register and depreciate it.",
  },
  {
    id: "rp-4",
    title: "GST on sales does not match the ledger",
    finding:
      "The four activity statements report $41,860.00 of GST on sales, and the ledger shows $43,115.00.",
    figure: { label: "GST not reported", amountCents: 125500 },
    document: { name: "Activity statements FY2025.pdf", location: "Page 1" },
    suggestion:
      "Ask the client which invoices are missing from the statements.",
  },
  {
    id: "rp-5",
    title: "A director owes the company money",
    finding:
      "The loan account of a director is $22,600.00 overdrawn at 30 June 2025, and no loan agreement is on file.",
    figure: { label: "Loan to a director", amountCents: 2260000 },
    document: {
      name: "Balance sheet 30 June 2025.pdf",
      location: 'Line "Loans to directors"',
    },
    suggestion: "Ask whether a loan agreement will be signed before lodgment.",
  },
  {
    id: "rp-6",
    title: "Restaurant bills are recorded as staff amenities",
    finding:
      "Eleven restaurant bills, $2,480.00 in total, are in the staff amenities account.",
    figure: { label: "Restaurant bills", amountCents: 248000 },
    document: {
      name: "General ledger FY2025.xlsx",
      location: 'Sheet "Expenses", row 77',
    },
    suggestion: "Move them to entertainment and do not claim a deduction.",
  },
];

export const CHAT_ANSWERS: readonly {
  about: readonly string[];
  text: string;
}[] = [
  {
    about: ["motor", "vehicle", "logbook"],
    text: "Motor vehicle expenses are $18,450.00 this year against $12,470.00 last year, which is 48% more. No logbook is on file, so the share of business use cannot be shown yet.",
  },
  {
    about: ["super"],
    text: "The June quarter contribution of $3,120.00 left the bank account on 31 July 2025, after the due date. The suggestion is to leave it out of this year's deductions until the client shows when it was paid.",
  },
  {
    about: ["machine", "bander", "asset", "repair"],
    text: "The edge bander cost $14,300.00 and is recorded under repairs and maintenance. It looks like a new asset, so the suggestion is to move it to the asset register.",
  },
  {
    about: ["gst", "statement"],
    text: "The activity statements report $41,860.00 of GST on sales and the ledger shows $43,115.00. The difference is $1,255.00, which points to invoices that are in the ledger but not in a statement.",
  },
  {
    about: ["director", "loan"],
    text: "The loan account of a director is $22,600.00 overdrawn at 30 June 2025. No loan agreement is on file, so the question for the client is whether one will be signed.",
  },
  {
    about: ["restaurant", "entertainment", "amenities"],
    text: "Eleven restaurant bills, $2,480.00 in total, sit in the staff amenities account. They read as entertainment, so the suggestion is to move them and not to claim them.",
  },
];

export const DEFAULT_CHAT_ANSWER =
  "I'm running in demo mode, but we can still have some fun! Ask me for a joke, or let's get down to business and talk about motor vehicle expenses or the loan to a director.";

const BARRYMORE_JOKE = [
  "An English gentleman away on business calls home. His butler answers.",
  "",
  'Gentleman: "Barrymore, how is my wife?"',
  'Butler: "One moment, sir... She\'s in her bedroom making love to another gentleman."',
  'Gentleman: "Take the gun from my desk and shoot them both."',
  'Butler: "Very good, sir... It\'s done. I shot your wife in the bedroom and the gentleman as he tried to escape through the conservatory."',
  'Gentleman: "But Barrymore, I don\'t have a conservatory!"',
  'Butler: "Then you must have the wrong number, sir."',
  'Gentleman: "Oh, terribly sorry."',
  'Butler: "Not at all, sir."',
].join("\n");

const ZORRO_JOKE = [
  "Zorro is visiting his married lover.",
  "",
  'Woman: "What if my husband comes home unexpectedly?"',
  "Zorro: \"Don't worry, darling. My horse is waiting right below the balcony. I'll jump onto his back and ride away.\"",
  "Reassured, she takes him to the bedroom. A little later, there's a knock at the door. Zorro immediately jumps off the balcony. The woman opens the front door and finds Zorro's horse standing there.",
  "Horse: \"Could you tell Zorro it's raining outside? I'll wait for him in the hallway.\"",
].join("\n");

const DOCTOR_JOKE = [
  "A doctor urgently needs to use the toilet and asks his trainee to look after the patients while he's away. When he returns, he asks:",
  "",
  'Doctor: "So, how did it go?"',
  'Trainee: "Pretty well. The first patient had constipation."',
  'Doctor: "What did you give him?"',
  'Trainee: "A laxative."',
  'Doctor: "And what happened?"',
  'Trainee: "He walked out of the office and suddenly started running."',
  'Doctor: "Good. Who was next?"',
  'Trainee: "A patient with diarrhoea."',
  'Doctor: "What did you give him?"',
  'Trainee: "A laxative."',
  'Doctor: "And what happened?"',
  'Trainee: "He ran out of the office, then suddenly gave up and started walking."',
  'Doctor: "Right... Anyone else?"',
  'Trainee: "Yes, a man with a terrible cough."',
  'Doctor: "And what did you give him?"',
  'Trainee: "A laxative."',
  'Doctor: "Are you crazy? You can\'t treat a cough with a laxative!"',
  'Trainee: "Really? Look out the window. He\'s holding on to a lamppost, too afraid to cough!"',
].join("\n");

export const CHAT_JOKES: readonly string[] = [
  BARRYMORE_JOKE,
  ZORRO_JOKE,
  DOCTOR_JOKE,
];

export const NO_MORE_JOKES =
  "That's all the jokes I've got. Time to get back to work! How about motor vehicle expenses or the loan to a director?";

const TOPICS = ["motor vehicle expenses", "the loan to a director"];

const CHAT_PROMPTS: readonly (readonly [string, readonly string[]])[] = [
  [DEFAULT_CHAT_ANSWER, ["joke", ...TOPICS]],
  [NO_MORE_JOKES, TOPICS],
];

const NONE: readonly string[] = [];

const DIALOGUES: readonly (readonly [string, readonly string[]])[] = [
  [BARRYMORE_JOKE, ["Gentleman", "Butler"]],
  [ZORRO_JOKE, ["Woman", "Zorro", "Horse"]],
  [DOCTOR_JOKE, ["Doctor", "Trainee"]],
];

// Also for a part of the answer: it is shown as a dialogue while it comes.
export function speakersIn(answer: string): readonly string[] {
  if (answer === "") return NONE;
  return DIALOGUES.find(([text]) => text.startsWith(answer))?.[1] ?? NONE;
}

// The phrases of a prepared answer that the visitor can pick as the next
// message. Only a text that is one of these answers, whole, has any.
export function promptsIn(answer: string): readonly string[] {
  return CHAT_PROMPTS.find(([text]) => text === answer)?.[1] ?? NONE;
}
