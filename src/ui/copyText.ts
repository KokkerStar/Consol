/** false = schowek niedostępny albo odmowa. Nigdy nie rzuca ani nie odrzuca Promise. */
export async function copyText(text: string): Promise<boolean> {
  try {
    // Safari pozwala na zapis tylko w obsłudze kliknięcia: przed tą linią nie ma `await`.
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
