import { Decoder, Encoder, StateView } from "@colyseus/schema";
import { MatchSchema, type PlayerSchema } from "../../../schema/MatchSchema";

/** Un client, tel que Colyseus le servirait : ce qu'il a décodé jusqu'ici. */
export interface LinkedClient {
  readonly state: MatchSchema;
  /** Taille du dernier envoi qu'il a reçu, en octets. */
  lastBytes: number;
}

/**
 * Ce que Colyseus fait d'un Schema, sans room ni réseau : l'encoder pour
 * chaque client selon sa vue, et le décoder chez lui. Suit le
 * `SchemaSerializer` de `@colyseus/core` : un passage partagé, puis un
 * passage par vue.
 */
export function createSchemaLink(state: MatchSchema) {
  const encoder = new Encoder(state);
  const clients: {
    view: StateView;
    decoder: Decoder<MatchSchema>;
    client: LinkedClient;
  }[] = [];

  return {
    /**
     * Un client entre et reçoit l'état complet. `own` est le joueur qu'il
     * incarne : lui seul en reçoit les champs privés. Sans, c'est un
     * spectateur.
     */
    join(own?: PlayerSchema): LinkedClient {
      const view = new StateView();
      if (own) view.add(own);
      const decoder = new Decoder(new MatchSchema());
      const it = { offset: 0 };
      encoder.encodeAll(it);
      const bytes = encoder.encodeAllView(view, it.offset, { ...it });
      decoder.decode(bytes);
      const client = { state: decoder.state, lastBytes: bytes.length };
      clients.push({ view, decoder, client });
      return client;
    },
    /** Envoie à chacun ce qui a changé depuis le dernier envoi. */
    flush(): void {
      const it = { offset: 0 };
      encoder.encode(it);
      const shared = it.offset;
      for (const { view, decoder, client } of clients) {
        const bytes = encoder.encodeView(view, shared, it);
        client.lastBytes = bytes.length;
        decoder.decode(bytes);
      }
      encoder.discardChanges();
    },
  };
}
