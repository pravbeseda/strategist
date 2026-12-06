import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { loadWorld } from '@strategist/core';
import type { CountryId, World } from '@strategist/core';
import type { Topology } from '@strategist/map-render';
import { firstValueFrom } from 'rxjs';

export interface LoadedWorld {
  readonly world: World;
  readonly topology: Topology;
}

const MAP = 'data/maps/europe';
const SCENARIO = 'data/scenarios/europe-modern';

/** The country's round flag, which the map pipeline writes beside the scenario. */
export function flagUrl(country: CountryId): string {
  return `${SCENARIO}/flags/${country}.svg`;
}

/** The map and scenario the game shows, loaded once from the bundled data files. */
@Injectable({ providedIn: 'root' })
export class WorldStore {
  private readonly http = inject(HttpClient);

  readonly loaded = signal<LoadedWorld | undefined>(undefined);
  readonly failed = signal(false);

  async load(): Promise<void> {
    try {
      const [map, scenario, topology] = await Promise.all([
        firstValueFrom(this.http.get<unknown>(`${MAP}/map.json`)),
        firstValueFrom(this.http.get<unknown>(`${SCENARIO}/scenario.json`)),
        // The topology is generated next to map.json and checked by the pipeline's contract tests.
        firstValueFrom(this.http.get<Topology>(`${MAP}/geometry.topo.json`)),
      ]);
      this.loaded.set({ world: loadWorld(map, scenario), topology });
    } catch (error) {
      this.failed.set(true);
      throw error;
    }
  }
}
