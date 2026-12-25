/** The parts of Guardian: what each one means, and what to do */
export const TOPICS = {
  score: {
    title: "Security score",
    about: "The average strength of your passwords, from 0 to 100.",
    tips: ["Aim for 80 or more.", "Change your weakest passwords first."],
  },
  weak: {
    title: "Weak passwords",
    about: "Short or common passwords. They are easy to guess.",
    tips: ["Use 16 characters or more.", "Let the generator make one for you."],
  },
  reused: {
    title: "Reused passwords",
    about: "The same password on more than one account. If one site leaks it, the others are open too.",
    tips: ["Give every account its own password.", "Start with your email and your bank."],
  },
  leaked: {
    title: "Leaked passwords",
    about: "Passwords that were found in known data leaks.",
    tips: ["Change them today.", "Turn on two-factor sign-in for these accounts."],
  },
  old: {
    title: "Unchanged for a year",
    about: "For your information only. A strong password that you use once does not get worse with time.",
    tips: ["Change it when it is weak, reused or leaked.", "Delete accounts that you no longer use."],
  },
  expiry: {
    title: "Expiring soon",
    about: "Cards, IDs and passwords that end within 90 days.",
    tips: ["Renew an ID early. It can take weeks.", "Update the item when the new card arrives."],
  },
  files: {
    title: "Attachments",
    about: "The files that you keep with your items.",
    tips: ["Delete files that you no longer need."],
  },
  devices: {
    title: "Devices",
    about: "The browsers and phones that opened your vault.",
    tips: ["If you do not know one, sign out the other devices. Then change your password and passphrase."],
  },
  backup: {
    title: "Backup",
    about: "A copy of your vault that you keep yourself.",
    tips: ["Make one every month.", "Keep it in more than one safe place."],
  },
} as const;

export type Topic = keyof typeof TOPICS;
