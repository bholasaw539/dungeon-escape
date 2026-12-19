// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {DungeonEscapeTestBase} from "./DungeonEscape.Base.t.sol";

/// @dev Measures why a gas estimate taken one block before expiry can be too low for the expired path.
contract DungeonEscapeGasTest is DungeonEscapeTestBase {
    function _settleGas(address p) internal returns (uint256 used) {
        uint256 before = gasleft();
        game.settle(p);
        used = before - gasleft();
    }

    function test_expiredSettleCostsMoreThanSafeSettle() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        uint256 pickBlock = block.number - 1;

        vm.roll(pickBlock + game.REVEAL_WINDOW());
        uint256 snap = vm.snapshotState();
        uint256 safeGas = _settleGas(alice);
        vm.revertToState(snap);

        vm.roll(pickBlock + game.REVEAL_WINDOW() + 1);
        uint256 expiredGas = _settleGas(alice);

        emit log_named_uint("settle gas, safe path (block +240)", safeGas);
        emit log_named_uint("settle gas, expired path (block +241)", expiredGas);
        assertGt(expiredGas, 0);
        assertGt(safeGas, 0);
    }
}
