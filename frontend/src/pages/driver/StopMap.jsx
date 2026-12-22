import MapView from '../../components/MapView';

// A map of stops (and the driver, when known). Loaded on demand so the map code is not part of every page.
export default function StopMap({ pins, userPos, selectedId, onSelect, height = 320 }) {
    return <MapView pins={pins} userPos={userPos} selectedId={selectedId} onSelect={onSelect} height={height} />;
}
