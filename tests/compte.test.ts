import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { Depot, DUREE_SESSION_MS } from "@/lib/compte/depot";
import { hacher, verifier, EMPREINTE_FACTICE } from "@/lib/compte/mots-de-passe";
import { IdentifiantsSchema, VillageSchema } from "@/lib/compte/validation";
import { cleNom, dureeBlocage } from "@/lib/compte/regles";
import { origineRefusee, tropDEssais } from "@/lib/compte/http";
import { newManualSession } from "@/lib/saisie";
import { GAME_DATA } from "@/lib/game-data";

const neuf = () => new Depot(new DatabaseSync(":memory:"));

describe("comptes", () => {
  it("hache les codes (sel aléatoire) et les vérifie", async () => {
    const a = await hacher("4821");
    const b = await hacher("4821");
    expect(a).not.toBe(b);
    expect(a).not.toContain("4821");
    expect(await verifier("4821", a)).toBe(true);
    expect(await verifier("4822", a)).toBe(false);
    expect(await verifier("x", EMPREINTE_FACTICE)).toBe(false);
  });

  it("un nom d'utilisateur ne sert qu'une fois, majuscules comprises", () => {
    const d = neuf();
    expect(d.creerUtilisateur("Guigui", "h")).toBeTypeOf("number");
    expect(d.creerUtilisateur("Guigui", "h")).toBeNull();
    expect(d.creerUtilisateur("guigui", "h")).toBeNull();
    expect(d.creerUtilisateur(" GUIGUI ", "h")).toBeNull();
    expect(d.creerUtilisateur("Guigui2", "h")).toBeTypeOf("number");
    // Le nom est gardé tel qu'il a été choisi ; on le retrouve quelle que soit la casse.
    expect(d.trouverParNom("GUIGUI")?.nom).toBe("Guigui");
    expect(cleNom("Élodie")).toBe(cleNom("élodie"));
  });

  it("bloque le compte après 5 codes faux d'affilée, de plus en plus longtemps", () => {
    expect([1, 4, 5, 6, 7].map(dureeBlocage)).toEqual([0, 0, 15 * 60_000, 30 * 60_000, 60 * 60_000]);
    expect(dureeBlocage(40)).toBe(24 * 3600_000);
    const d = neuf();
    const id = d.creerUtilisateur("Joueur", "h")!;
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++) expect(d.noterEchec(id, t0)).toBe(0);
    expect(d.noterEchec(id, t0)).toBe(t0 + 15 * 60_000);
    expect(d.trouverParNom("joueur")?.bloqueJusqua).toBe(t0 + 15 * 60_000);
    d.noterSucces(id);
    expect(d.trouverParNom("joueur")).toMatchObject({ echecs: 0, bloqueJusqua: 0 });
  });

  it("met de côté les anciens comptes par e-mail sans les détruire", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE utilisateurs (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, hash TEXT NOT NULL, cree_le TEXT NOT NULL);
      CREATE TABLE sessions (jeton TEXT PRIMARY KEY, utilisateur_id INTEGER NOT NULL, expire_le INTEGER NOT NULL);
      CREATE TABLE villages (utilisateur_id INTEGER PRIMARY KEY, donnees TEXT NOT NULL, maj_le TEXT NOT NULL);
      INSERT INTO utilisateurs VALUES (1, 'a@b.fr', 'h', 'x');`);
    const d = new Depot(db);
    expect((db.prepare("SELECT email FROM utilisateurs_v0").get() as { email: string }).email).toBe("a@b.fr");
    expect(d.creerUtilisateur("Nouveau", "h")).toBeTypeOf("number");
    new Depot(db); // une seconde ouverture ne refait pas la migration
    expect(d.trouverParNom("nouveau")?.nom).toBe("Nouveau");
  });

  it("sessions : jeton valable 30 jours, stocké sous forme d'empreinte, révocable", () => {
    const d = neuf();
    const id = d.creerUtilisateur("Joueur", "h")!;
    const t0 = 1_000_000;
    const jeton = d.creerSession(id, t0);
    expect(d.utilisateurDeJeton(jeton, t0 + 1000)?.nom).toBe("Joueur");
    expect(d.utilisateurDeJeton(jeton, t0 + DUREE_SESSION_MS + 1)).toBeNull();
    expect(d.utilisateurDeJeton("faux", t0)).toBeNull();
    d.supprimerSession(jeton);
    expect(d.utilisateurDeJeton(jeton, t0 + 1000)).toBeNull();
  });

  it("garde le village du compte, et l'efface avec le compte", () => {
    const d = neuf();
    const id = d.creerUtilisateur("Joueur", "h")!;
    const v = VillageSchema.parse(newManualSession(GAME_DATA, 14));
    d.ecrireVillage(id, v);
    expect((d.lireVillage(id) as { townHall: number }).townHall).toBe(14);
    d.ecrireVillage(id, { ...v, townHall: 15 });
    expect((d.lireVillage(id) as { townHall: number }).townHall).toBe(15);
    d.supprimerUtilisateur(id);
    expect(d.lireVillage(id)).toBeNull();
  });

  it("le village enregistré ne contient jamais l'image", () => {
    const v = VillageSchema.parse({ ...newManualSession(GAME_DATA, 10), imageUrl: "data:image/jpeg;base64,AAAA" });
    expect(v.imageUrl).toBeNull();
  });

  it("valide le nom d'utilisateur et le code à 4 chiffres", () => {
    const ok = (nom: string, code = "0420") => IdentifiantsSchema.safeParse({ nom, code }).success;
    expect(IdentifiantsSchema.safeParse({ nom: " Guigui ", code: "0420" }).data?.nom).toBe("Guigui");
    expect(ok("Élodie_92")).toBe(true);
    expect(ok("ab")).toBe(false);
    expect(ok("a".repeat(21))).toBe(false);
    expect(ok("deux mots")).toBe(false);
    expect(ok("<script>")).toBe(false);
    expect(ok("Guigui", "123")).toBe(false);
    expect(ok("Guigui", "12345")).toBe(false);
    expect(ok("Guigui", "12a4")).toBe(false);
  });

  it("refuse les requêtes d'un autre site et limite les essais", () => {
    const req = (origin: string) => new Request("http://site.test/api/compte", { method: "POST", headers: { origin, host: "site.test" } });
    expect(origineRefusee(req("http://site.test"))).toBe(false);
    expect(origineRefusee(req("https://pirate.test"))).toBe(true);
    for (let i = 0; i < 3; i++) expect(tropDEssais("cle-test", 3, 1000, 10)).toBe(false);
    expect(tropDEssais("cle-test", 3, 1000, 10)).toBe(true);
    expect(tropDEssais("cle-test", 3, 1000, 2000)).toBe(false);
  });
});
