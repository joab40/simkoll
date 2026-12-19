import React from 'react'

export function PrivacyNotice({ expanded = false }) {
  return <details className="privacy-notice" open={expanded}>
    <summary>Så används dina uppgifter</summary>
    <p>Du och din vårdnadshavare kan fråga <a href="mailto:info@sundsvalls-ss.se">Sundsvalls Simsällskap</a> om dina uppgifter. Föreningen ansvarar för hur uppgifterna används i sin verksamhet.</p>
    <p><strong>Träning och hälsa.</strong> Din profil hjälper dig och tränarna att planera pass och följa närvaro, mål och resultat. Tränarna kan se dina personliga svar om till exempel sömn, sjukdom och smärta. Skriv inga diagnoser eller personnummer i fritext. Gruppvalet i tränarvyn är ett filter. Även andra tränare i klubben kan ha åtkomst.</p>
    <p><strong>Utan namn.</strong> Om du svarar anonymt sparas själva incheckningen utan profil-id. Tränare kan se enskilda svar och kommentarer. Tidpunkt eller text kan avslöja vem du är. Aktivitet, poäng och eventuell registrering av pass kan ändå sparas på din profil.</p>
    <p><strong>Tävlingslicens.</strong> Du kan använda Simkoll utan licensnummer. Huvudtränare och superadmin kan föra in och kontrollera numret från klubbens underlag för att identifiera dig vid tävlingar. Du ser det i Min profil. Det ingår i din personliga dataexport och skickas inte från licensfältet till AI eller tävlingstjänster. Klubben kan ta bort det separat när det inte längre behövs. Det raderas också när profilen arkiveras eller tas bort.</p>
    <p><strong>Meddelanden och spel.</strong> Andra deltagare kan se till exempel ditt visningsnamn, inlägg och placeringar. Dela bara bilder som du får visa för mottagarna.</p>
    <p><strong>AI.</strong> Beroende på funktion kan frågor, träningsuppgifter, text eller valda bilder och videor skickas till OpenAI. Fråga tränaren om du är osäker. Ett ja till användarvillkoren är inget samtycke till AI eller behandling av hälsouppgifter.</p>
    <p><strong>Dina rättigheter.</strong> Be klubben om en kopia, rättelse, radering eller begränsning. Du kan också invända i vissa fall och ta tillbaka ett samtycke. Kontakta <a href="mailto:info@sundsvalls-ss.se">info@sundsvalls-ss.se</a> utan att mejla känsliga uppgifter. Du kan klaga hos <a href="https://www.imy.se/" target="_blank" rel="noreferrer">IMY</a>.</p>
    <p>Klubbens <a href="https://www.sundsvalls-ss.se/docs/818/28353/SSS%20Integritetspolicy.pdf" target="_blank" rel="noreferrer">integritetspolicy (PDF)</a> anger avtal som grund för bland annat träning och licenshantering. Uppgifter ska tas bort när de inte längre behövs, med hänsyn till lag och avtal. Att pausa ett konto raderar inte historiken. Fråga klubben vad som gäller för en viss uppgift.</p>
  </details>
}
