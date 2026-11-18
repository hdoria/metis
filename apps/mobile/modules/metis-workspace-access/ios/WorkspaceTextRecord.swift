import Foundation

enum WorkspaceTextSourceExpectation { case any, absent, exact(Data) }

struct WorkspaceTextChange {
  let path: String
  let content: String
  let expectedSource: WorkspaceTextSourceExpectation

  init(path: String, content: String, expectedSource: WorkspaceTextSourceExpectation = .any) {
    self.path = path
    self.content = content
    self.expectedSource = expectedSource
  }

  init(bridgeFields: [String: String]) throws {
    guard let path = bridgeFields["path"], let content = bridgeFields["content"] else {
      throw WorkspaceFileError.invalidPath
    }
    let expectedSource: WorkspaceTextSourceExpectation
    switch bridgeFields["sourceExpectation"] {
    case nil:
      expectedSource = .any
    case "absent":
      expectedSource = .absent
    case "exact":
      guard let source = bridgeFields["expectedSource"] else { throw WorkspaceTextRecoveryError.invalidRecord }
      expectedSource = .exact(Data(source.utf8))
    default:
      throw WorkspaceTextRecoveryError.invalidRecord
    }
    self.init(path: path, content: content, expectedSource: expectedSource)
  }

  var fingerprint: WorkspaceTextFingerprint {
    .init(path: path, digest: textRecoveryDigest(Data(content.utf8)))
  }
}

struct WorkspaceTextFingerprint: Codable, Equatable {
  let path: String
  let digest: String
}

struct PendingWorkspaceText: Codable {
  let path: String
  let before: String?
  let content: Data

  var fingerprint: WorkspaceTextFingerprint {
    .init(path: path, digest: textRecoveryDigest(content))
  }
}

struct WorkspaceTextRecord: Codable {
  let version: Int
  let identifier: String?
  let entries: [PendingWorkspaceText]

  init(identifier: String?, entries: [PendingWorkspaceText]) {
    version = 2
    self.identifier = identifier
    self.entries = entries
  }

  static func read(_ data: Data) throws -> WorkspaceTextRecord {
    try readVersionedTextRecord(data, from: LegacyPendingText.self) { old in
      .init(identifier: old.identifier, entries: [.init(path: old.path, before: old.before, content: old.content)])
    } validate: { $0.identifier != nil }
  }
}

struct CompletedWorkspaceText: Codable {
  let version: Int
  let identifier: String
  let entries: [WorkspaceTextFingerprint]

  init(identifier: String, entries: [WorkspaceTextFingerprint]) {
    version = 2
    self.identifier = identifier
    self.entries = entries
  }

  static func read(_ data: Data) throws -> CompletedWorkspaceText {
    try readVersionedTextRecord(data, from: LegacyCompletedText.self) { old in
      .init(identifier: old.identifier, entries: [.init(path: old.path, digest: old.digest)])
    }
  }
}

private struct LegacyPendingText: Decodable {
  let path: String
  let before: String?
  let content: Data
  let identifier: String?
}

private struct LegacyCompletedText: Decodable {
  let identifier: String
  let path: String
  let digest: String
}

private struct TextRecordVersion: Decodable { let version: Int }

private func readVersionedTextRecord<Legacy: Decodable, Record: Decodable>(
  _ data: Data,
  from legacy: Legacy.Type,
  convert: (Legacy) -> Record,
  validate: (Record) -> Bool = { _ in true }
) throws -> Record {
  let decoder = JSONDecoder()
  let version = try decoder.decode(TextRecordVersion.self, from: data).version
  if version == 1 { return convert(try decoder.decode(legacy, from: data)) }
  guard version == 2 else { throw WorkspaceTextRecoveryError.invalidRecord }
  let record = try decoder.decode(Record.self, from: data)
  guard validate(record) else { throw WorkspaceTextRecoveryError.invalidRecord }
  return record
}

func validateTextBatchPaths(_ paths: [String]) throws {
  let unique = Set(paths)
  guard !paths.isEmpty, unique.count == paths.count else { throw WorkspaceTextRecoveryError.invalidRecord }
  for path in paths {
    var parent = ""
    for part in path.split(separator: "/").dropLast() {
      parent += parent.isEmpty ? String(part) : "/" + part
      if unique.contains(parent) { throw WorkspaceTextRecoveryError.invalidRecord }
    }
  }
}
