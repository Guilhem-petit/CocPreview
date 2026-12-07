import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { Depot, DUREE_SESSION_MS } from "@/lib/compte/depot";
import { hacher, verifier, EMPREINTE_FACTICE } from "@/lib/compte/mots-de-passe";
import { IdentifiantsSchema, VillageSchema } from "@/lib/compte/validation";
import { origineRefusee, tropDEssais } from "@/lib/compte/http";
import { newManualSession } from "@/lib/saisie";
import { GAME_DATA } from "@/lib/game-data";

const neuf = () => new Depot(new DatabaseSync(":memory:"));

describe("comptes", () => {
  it("hache les mots de passe (sel aléatoire) et les vérifie", async () => {
    const a = await hacher("motdepasse1");
    const b = await hacher("motdepasse1");
    expect(a).not.toBe(b);
    expect(a).not.toContain("motdepasse1");
    expect(await verifier("motdepasse1", a)).toBe(true);
    expect(await verifier("mauvais", a)).toBe(false);
    expect(await verifier("x", EMPREINTE_FACTICE)).toBe(false);
  });

  it("refuse un e-mail déjà utilisé", () => {
    const d = neuf();
    expect(d.creerUtilisateur("a@b.fr", "h")).toBeTypeOf("number");
    expect(d.creerUtilisateur("a@b.fr", "h")).toBeNull();
  });

  it("sessions : jeton valable 30 jours, stocké sous forme d'empreinte, révocable", () => {
    const d = neuf();
    const id = d.creerUtilisateur("a@b.fr", "h")!;
    const t0 = 1_000_000;
    const jeton = d.creerSession(id, t0);
    expect(d.utilisateurDeJeton(jeton, t0 + 1000)?.email).toBe("a@b.fr");
    expect(d.utilisateurDeJeton(jeton, t0 + DUREE_SESSION_MS + 1)).toBeNull();
    expect(d.utilisateurDeJeton("faux", t0)).toBeNull();
    d.supprimerSession(jeton);
    expect(d.utilisateurDeJeton(jeton, t0 + 1000)).toBeNull();
  });

  it("garde le village du compte, et l'efface avec le compte", () => {
    const d = neuf();
    const id = d.creerUtilisateur("a@b.fr", "h")!;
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

  it("valide e-mail et mot de passe", () => {
    expect(IdentifiantsSchema.safeParse({ email: " A@B.FR ", motDePasse: "12345678" }).data?.email).toBe("a@b.fr");
    expect(IdentifiantsSchema.safeParse({ email: "pas-un-mail", motDePasse: "12345678" }).success).toBe(false);
    expect(IdentifiantsSchema.safeParse({ email: "a@b.fr", motDePasse: "court" }).success).toBe(false);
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
