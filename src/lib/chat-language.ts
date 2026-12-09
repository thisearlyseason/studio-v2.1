export const chatLanguageWarning = 'Please remove the swearing or vulgar language before sending.';

// Match whole words so ordinary team vocabulary such as "pass" stays usable.
const vulgarWord = /\b(?:(?:mother)?fuck(?:s|ed|ers?|ing|head|wit)?|(?:bull|horse|dip|holy)?shit(?:s|ty|ting|ted|head)?|bitch(?:es|ing|y)?|ass(?:es|holes?|hats?)?|arse(?:holes?)?|bastards?|damn(?:ed|it)?|goddamn(?:ed|it)?|hell|crap(?:py)?|piss(?:ed|ing|es)?|dicks?(?:heads?)?|cocks?(?:suckers?)?|cunts?|twats?|wank(?:ers?|ing)?|pricks?|puss(?:y|ies)|whores?|sluts?|bollocks|tits?|douche(?:bags?)?|blowjobs?|jackass(?:es)?|fagg?ots?|nigg(?:ers?|as?))\b/i;

export function containsChatProfanity(input: string) {
  const substitutions: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
  const normalized = input.normalize('NFKD').replace(new RegExp('[\\p{M}\\p{Cf}]', 'gu'), '')
    .toLowerCase().replace(/[013457@$]/g, char => substitutions[char]);
  const joined = normalized.replace(/(?<=[a-z])[._*-]+(?=[a-z])/g, '')
    .replace(/\b[a-z](?:\s+[a-z]){2,}\b/g, word => word.replace(/\s/g, ''));
  return [normalized, joined].some(value => vulgarWord.test(value) ||
    vulgarWord.test(value.replace(/([a-z])\1{2,}/g, '$1')));
}
