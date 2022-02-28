import { writable, readable } from 'svelte/store';

const Layers = () => {
    const { subscribe, set, update } = writable([]);

    return {
        subscribe,
        clear: () => set([]),
        add: (layer) => update(x => x.push(layer)),
        del: (layer) => update(x => x.filter(v => v !== layer)),
    }
};

const RendererInterface = {
    Layers: Layers(),
};

export default RendererInterface;