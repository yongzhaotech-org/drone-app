const Home = () => (
  <article>
    <h2>Tactical Drone Operations</h2>
    <p>
      Monitor a simulated drone fleet over the Toronto sector. The map brings
      aircraft positions, flight paths, and communications health together in a
      live operational view.
    </p>
    <h2>Live Fleet Map</h2>
    <p>
      Open <strong>Multiple Drones</strong> to view 200 aircraft moving inside a
      geofenced area. Each marker follows its reported position and heading, and
      its color shows whether its telemetry is current or stale. The operations
      panel summarizes the WebSocket connection, total, active and stale tracks,
      frame age, and the lead aircraft's position and altitude.
    </p>
    <h2>WebSocket Telemetry</h2>
    <p>
      The fleet simulator streams compact telemetry frames to the map over a
      WebSocket connection at 50 updates per second (50 Hertz). Map markers update with
      each frame, while the status panel refreshes twice per second (2 Hertz) so you can
      see connection health and how recently the last frame arrived.
    </p>
    <h2>Communications Resilience</h2>
    <p>
      Use <strong>SIMULATE 15% PACKET LOSS</strong> to mark roughly one in seven
      aircraft as having stale communications. The map changes those markers
      and the stale-track count updates in the panel. Restore communications to
      return the fleet to normal. The <strong>Single Drone</strong> view offers
      a separate locally simulated track for a closer look at one aircraft.
    </p>
    <p>
      Select <strong>Multiple Drones</strong> from the navigation to explore the
      fleet view.
    </p>
  </article>
)

export default Home;
