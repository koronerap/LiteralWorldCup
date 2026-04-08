const countryToCode = {
    Turkey: 'TR', Brazil: 'BR', Germany: 'DE', Spain: 'ES', Italy: 'IT',
    France: 'FR', England: 'GB-ENG', Argentina: 'AR', Portugal: 'PT',
    Netherlands: 'NL', Japan: 'JP', 'South Korea': 'KR', Nigeria: 'NG',
    Ghana: 'GH', Egypt: 'EG', Morocco: 'MA', Croatia: 'HR', Serbia: 'RS',
    Sweden: 'SE', Greece: 'GR', Mexico: 'MX', Colombia: 'CO', Belgium: 'BE',
    Denmark: 'DK', Norway: 'NO', Poland: 'PL', 'Czech Republic': 'CZ',
    Senegal: 'SN', Cameroon: 'CM', USA: 'US', Scotland: 'GB-SCT',
    Ireland: 'IE',
};

// England and Scotland don't have standard regional indicator flag emojis
// on all platforms, so we use hardcoded emoji for those.
const specialFlags = {
    'GB-ENG': '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    'GB-SCT': '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
};

export function flag(nationality) {
    const code = countryToCode[nationality];
    if (!code) return '';
    if (specialFlags[code]) return specialFlags[code];
    return code
        .toUpperCase()
        .split('')
        .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
        .join('');
}
