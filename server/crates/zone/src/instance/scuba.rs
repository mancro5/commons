//! Scuba diving together: the dive itself is each diver's own client's
//! (`client/src/ui/scuba.ts`); here where each diver is in the pond they're
//! down in is passed on to everyone nearby, so divers in the same pond see
//! each other swimming there. And what each dive has to tell the others (the
//! creatures one of them runs for everyone, harpoon lines) is passed on too.

use super::Instance;
use commons_protocol::ServerMsg;

/// The most a diver's sync may carry (bytes).
const MAX_SYNC: usize = 3000;

impl Instance {
    /// A diver's whereabouts in pond `pond` (the client's own key for it):
    /// passed on to those round them (`state` 0: they've come up).
    #[allow(clippy::too_many_arguments)]
    pub(super) fn scuba_move(&mut self, id: u32, pond: u32, x: u16, y: u16, pose: u8, tilt: u8, state: u8, now: u32) {
        let Some(a) = self.avatars.get_mut(&id) else {
            return;
        };
        if !a.play_rl.try_take(now as u64) {
            return;
        }
        let cell = a.cell;
        self.broadcast(cell, &ServerMsg::Diver { id, pond, x, y, pose, tilt, state }, Some(id));
    }

    /// What a diver's dive has to tell the others in pond `pond`: passed on as it is
    /// (the clients make sense of it), if it's not too big and they're not sending too often.
    pub(super) fn scuba_sync(&mut self, id: u32, pond: u32, data: String, now: u32) {
        if data.len() > MAX_SYNC {
            return;
        }
        let Some(a) = self.avatars.get_mut(&id) else {
            return;
        };
        if !a.sync_rl.try_take(now as u64) {
            return;
        }
        let cell = a.cell;
        self.broadcast(cell, &ServerMsg::DiverSync { id, pond, data }, Some(id));
    }
}
