import { appStoreListing } from "./app-store-listing";
import { welcomeHtml } from "./welcome-format";
import { escapeHtml } from "./html-escape";
export const instructions = [
  [
    "Accept your invitation",
    "Open the invitation and check the team name.",
  ],
  [
    "Create your account or sign in",
    "Sign in or create an account and verify your email. Under 18? Use the personal invitation your coach or guardian arranged for you.",
  ],
  [
    "Connect to your team",
    "Joining as a parent? Ask your player to join with their own invitation, or enroll their linked profile yourself so they appear on the roster. If they already joined, connect their account in Family Hub.",
  ],
];

type WelcomeMail = {
  color?: string;
  season?: string;
  name: string;
  subject: string;
  headline?: string;
  sport: string;
  message: string;
  formattedMessage?: unknown;
  reply: string;
  invitation: string;
  base: string;
  code?: string;
  style: string;
  publicLogo?: string;
};
export function renderTeamWelcomeEmail({
  name,
  subject,
  headline,
  sport,
  message,
  formattedMessage,
  reply,
  invitation,
  base,
  code,
  style,
  publicLogo,
  color,
  season,
}: WelcomeMail) {
  const brandRed = "#c91f26";
  const teamColor = color && /^#[0-9a-f]{6}$/i.test(color) ? color : "#dedee3";
  const title = escapeHtml(headline?.trim() || `Welcome to ${name}`);
  const guide = base + "/getting-started";
  const accessLinks = [
    ["Download on the App Store", appStoreListing],
    ["Open The Squad website", "https://www.thesquad.pro/"],
    ["Install the Android web app", "https://www.thesquad.pro/download#install-web-app"],
  ];
  const plain = [
    subject,
    headline?.trim() && headline.trim() !== subject ? headline.trim() : "",
    message,
    invitation,
    ...instructions.map(
      ([title, detail], i) => `${i + 1}. ${title}. ${detail}`,
    ),
    code ? `Join code: ${code}` : "",
    guide,
    ...accessLinks.map(([label, url]) => label + ": " + url),
    reply,
  ]
    .filter(Boolean)
    .join("\n\n");
  const classic = style === "Classic";
  const modern = style === "Modern";
  const navy = "#0b2043";
  const font = classic ? "Georgia,Times New Roman,serif" : "Arial,Helvetica,sans-serif";
  const paper = classic ? "#fffdf7" : "#ffffff";
  const logo = publicLogo
    ? `<img src="${escapeHtml(publicLogo)}" width="52" alt="${escapeHtml(name)} logo" style="display:inline-block;width:52px;height:auto;vertical-align:middle">`
    : "";
  const identity = [name,sport,season].filter(Boolean).map(escapeHtml).join(" · ");
  const wordmark = `<img src="${escapeHtml(base)}/logo-light.png" width="100" alt="The Squad" style="display:inline-block;width:100px;height:auto;vertical-align:middle">`;
  const varsity = "#193c37";
  const stripe = `<tr aria-hidden="true"><td style="height:5px;line-height:5px;font-size:0;background:${teamColor}">&nbsp;</td></tr>`;
  const buttonRadius = classic ? "8px" : modern ? "12px" : "999px";
  let header: string;
  if (classic) {
    header = `<tr><td align="center" style="padding:26px 22px 22px;background:#faf4e5;border-top:8px double ${varsity};border-bottom:8px double ${varsity}">${logo}
      <p style="margin:8px 0;color:${varsity};font:bold 12px Arial,sans-serif;text-transform:uppercase;letter-spacing:2px">${identity}</p>
      <h1 style="margin:12px 0 0;color:${varsity};font:bold italic 36px/1.12 Georgia,serif">${title}</h1></td></tr>`;
  } else if (modern) {
    header = `<tr><td bgcolor="#e8f4f3" style="padding:24px;border-left:8px solid ${teamColor};border-bottom:2px solid #186765">
      <table role="presentation" width="100%"><tr><td style="color:#35475b;font:600 14px Arial,sans-serif">${identity}</td><td align="right">${logo}</td></tr></table>
      <h1 style="margin:20px 0 0;color:${navy};font:italic 700 32px/1.15 Arial,sans-serif">${title}</h1></td></tr>`;
  } else {
    header = `${stripe}<tr><td bgcolor="${navy}" style="padding:22px 24px;border-bottom:7px solid ${brandRed}">
      <table role="presentation" width="100%"><tr><td>${wordmark}</td><td align="right">${logo}</td></tr></table>
      <p style="margin:20px 0 6px;color:#e2e8f0;font:bold 12px Arial,sans-serif;letter-spacing:1px;text-transform:uppercase">${identity}</p>
      <h1 style="margin:0;color:#fff;font:italic 900 40px/1.05 Arial,sans-serif">${title}</h1></td></tr>`;
  }
  const steps = instructions.map(([label, detail], index) => `
    <tr><td valign="top" width="42" style="padding:10px 4px"><span style="display:inline-block;min-width:28px;line-height:28px;text-align:center;border-radius:${classic ? "4px" : modern ? "8px" : "50%"};background:${classic ? varsity : modern ? "#186765" : navy};color:white;font:bold 14px/28px Arial,sans-serif">${index + 1}</span></td>
    <td style="padding:8px 0"><strong>${escapeHtml(label)}</strong><br>${escapeHtml(detail)}</td></tr>`).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${classic ? "#ede9df" : modern ? "#e9eff3" : "#e9ecf1"};color:#171719;font:16px/1.5 ${font}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:16px 8px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:${paper};border:1px solid ${classic ? "#c7beac" : "#d8e1e9"}">
${header}
<tr><td style="padding:24px">
<div style="margin:0 0 20px">${welcomeHtml(formattedMessage) ?? escapeHtml(message).replace(/\n/g,"<br>")}</div>
<a href="${escapeHtml(invitation)}" style="display:inline-block;border-radius:${buttonRadius};background:${classic ? varsity : modern ? "#155958" : brandRed};color:#fff;padding:14px 26px;text-decoration:none;font-weight:bold">Accept Your Team Invitation</a>
${code ? `<p>Team join code: <strong>${escapeHtml(code)}</strong></p>` : ""}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:24px;border-top:${classic ? "5px double #193c37" : "2px solid #d6e0ea"};background:${modern ? "#f4f8fa" : paper}">${steps}</table>
<p style="margin:20px 0 6px"><a href="${escapeHtml(guide)}"><img src="${escapeHtml(base)}/how-to/screenshots/join-review.webp" width="480" alt="Team confirmation screen in The Squad" style="display:block;width:100%;max-width:480px;height:auto"></a></p>
<p style="margin:4px 0;font-size:14px;color:#52525b">Check the team name before you confirm.</p>
<p><a href="${escapeHtml(guide)}" style="color:${brandRed};font-weight:bold">Getting Started guide</a></p>
<div style="border-top:1px solid #d8e1e9;padding-top:10px;margin-top:20px">${accessLinks.map(([label,url]) => `<a href="${url}" style="display:block;padding:7px 0;color:${navy};font-weight:bold;text-decoration:underline">${label}</a>`).join("")}</div>
${reply ? `<p style="margin-bottom:0">Questions? Contact ${escapeHtml(reply)}</p>` : ""}
</td></tr><tr><td bgcolor="${classic ? varsity : navy}" style="padding:16px 24px;color:#fff;font-size:13px">${classic || modern ? wordmark + "<br>" : ""}The Squad · ${escapeHtml(name)}</td></tr>
</table></td></tr></table></body></html>`;
  return { html, plain };
}
