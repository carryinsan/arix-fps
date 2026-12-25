import { REGION_LIST, REGIONS, type RegionId } from '../config/world.config';
import { POI_DATA, type POIDefinition } from '../world/locations/poi.data';
import type { VeyraHeightmap } from '../world/terrain/Heightmap';

export interface LocationPanelCallbacks {
  onSelectPOI: (poi: POIDefinition) => void;
  onExplorePOI: (poi: POIDefinition) => void;
  onFilterRegion: (region: RegionId | 'all') => void;
}

/**
 * Searchable 20-Location Directory + Region Filter Pills + Selected POI Inspection Drawer.
 */
export class LocationPanel {
  private readonly listEl: HTMLElement;
  private readonly filterBarEl: HTMLElement;
  private readonly searchInput: HTMLInputElement;
  private readonly detailCardEl: HTMLElement;
  private readonly heightmap: VeyraHeightmap;
  private readonly callbacks: LocationPanelCallbacks;

  private activeRegion: RegionId | 'all' = 'all';
  private searchQuery = '';
  private selectedPoi: POIDefinition = POI_DATA[8]; // Default: Meridian City

  constructor(
    listEl: HTMLElement,
    filterBarEl: HTMLElement,
    searchInput: HTMLInputElement,
    detailCardEl: HTMLElement,
    heightmap: VeyraHeightmap,
    callbacks: LocationPanelCallbacks
  ) {
    this.listEl = listEl;
    this.filterBarEl = filterBarEl;
    this.searchInput = searchInput;
    this.detailCardEl = detailCardEl;
    this.heightmap = heightmap;
    this.callbacks = callbacks;

    this.buildRegionFilters();
    this.searchInput.addEventListener('input', () => {
      this.searchQuery = this.searchInput.value.trim().toLowerCase();
      this.renderList();
    });

    this.renderList();
    this.renderDetailCard(this.selectedPoi);
  }

  public selectPOI(poi: POIDefinition): void {
    this.selectedPoi = poi;
    this.renderList();
    this.renderDetailCard(poi);
  }

  public getSelectedPOI(): POIDefinition {
    return this.selectedPoi;
  }

  private buildRegionFilters(): void {
    this.filterBarEl.innerHTML = '';
    const allBtn = document.createElement('button');
    allBtn.className = 'filter-pill active';
    allBtn.textContent = 'All (20)';
    allBtn.onclick = () => this.setRegion('all');
    this.filterBarEl.appendChild(allBtn);

    for (const reg of REGION_LIST) {
      const btn = document.createElement('button');
      btn.className = 'filter-pill';
      btn.dataset.region = reg.id;
      btn.innerHTML = `<span class="dot" style="background:${reg.accentColor}"></span>${reg.name.split(' ')[0]}`;
      btn.onclick = () => this.setRegion(reg.id);
      this.filterBarEl.appendChild(btn);
    }
  }

  private setRegion(region: RegionId | 'all'): void {
    this.activeRegion = region;
    this.filterBarEl.querySelectorAll('.filter-pill').forEach((el) => {
      const btn = el as HTMLButtonElement;
      const isActive =
        (region === 'all' && !btn.dataset.region) || btn.dataset.region === region;
      btn.classList.toggle('active', isActive);
    });
    this.callbacks.onFilterRegion(region);
    this.renderList();
  }

  private renderList(): void {
    const filtered = POI_DATA.filter((poi) => {
      if (this.activeRegion !== 'all' && poi.region !== this.activeRegion) return false;
      if (!this.searchQuery) return true;
      const hay = `${poi.name} ${poi.identity} ${REGIONS[poi.region].name} ${poi.tags.join(' ')}`.toLowerCase();
      return hay.includes(this.searchQuery);
    });

    this.listEl.innerHTML = '';
    if (filtered.length === 0) {
      this.listEl.innerHTML = '<div class="empty-state">No matching locations found.</div>';
      return;
    }

    for (const poi of filtered) {
      const reg = REGIONS[poi.region];
      const item = document.createElement('button');
      item.className = `poi-item ${poi.id === this.selectedPoi.id ? 'selected' : ''}`;
      item.innerHTML = `
        <span class="poi-num" style="background:${reg.accentColor}">${String(poi.number).padStart(2, '0')}</span>
        <div class="poi-meta">
          <div class="poi-name">${poi.name}</div>
          <div class="poi-sub">${reg.name} · (${poi.x}, ${poi.z})</div>
        </div>
      `;
      item.onclick = () => {
        this.selectedPoi = poi;
        this.callbacks.onSelectPOI(poi);
        this.renderList();
        this.renderDetailCard(poi);
      };
      this.listEl.appendChild(item);
    }
  }

  private renderDetailCard(poi: POIDefinition): void {
    const reg = REGIONS[poi.region];
    const elev = Math.round(this.heightmap.getHeight(poi.x, poi.z));
    this.detailCardEl.innerHTML = `
      <div class="detail-header">
        <span class="region-badge" style="border-color:${reg.accentColor};color:${reg.accentColor}">
          0${reg.index} · ${reg.name}
        </span>
        <span class="coord-chip">X ${poi.x}m · Z ${poi.z}m · ${elev}m</span>
      </div>
      <h2 class="detail-title">${String(poi.number).padStart(2, '0')}. ${poi.name}</h2>
      <p class="detail-identity">${poi.identity}</p>
      <p class="detail-desc">${poi.description}</p>
      <div class="detail-tags">
        ${poi.tags.map((t) => `<span class="tag">${t}</span>`).join('')}
      </div>
      <button id="btn-explore-poi" class="btn-primary btn-explore-full">
        Explore ${poi.name} in 3D →
      </button>
    `;

    const exploreBtn = this.detailCardEl.querySelector('#btn-explore-poi');
    exploreBtn?.addEventListener('click', () => this.callbacks.onExplorePOI(poi));
  }
}
