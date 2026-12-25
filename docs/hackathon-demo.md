# N−1 | Release evidence for the Open Agentic Web

## Submission description

Release engineers need to know whether several green checks would still support
a deployment if their shared provider failed. N−1 reads a public GitHub commit,
groups its evidence by origin, and simulates losing those origins. Five model
roles review the repository, CI, dependencies, verification gaps and next action.
A deterministic policy decides whether the evidence supports release. Model
opinions never count as new evidence.

The browser runtime exposes website tools through a public agent network.
Two peer pages answer read-only tree and commit requests after user approval.
Both queries share GitHub, so neither increases independent support. A separate
signed exercise demonstrates how a new independent source can repair a decision.

## Browser demonstration outline for the entrant

* 0–15 seconds. Open the [site](https://sivasakthi-vengatesan.github.io/N-1/).
  Ask why two agreeing agents could still be wrong. Open the free Decision Workspace
  and show the live repository input. Keep credentials off screen.
* 15–45 seconds. Show a completed five-role investigation in the workspace.
  Expand Inputs and model. Explain how the verifier receives the CI and
  dependency findings. Use the default free browser model. No provider key is needed.
* 45–75 seconds. Show the evidence roots and the shared provider. Approve
  one peer check, simulate the GitHub outage and restore the evidence.
* 75–100 seconds. Open Request and run the separate controlled recovery
  example. Show the margin falling to one and recovering to two.
* 100–110 seconds. Show the decision report and explain what the release
  engineer should verify next.

Record in your own voice. Use a clean browser profile and hide private data.
The public workspace is [here](https://sivasakthi-vengatesan.github.io/N-1/workspace/?live=1).
For a reproducible historical example use Sivasakthi-Vengatesan/N-1 at
50e8d7bf64f757061b99678bcc9677fedc3592f5. GitHub can expire old check records.
