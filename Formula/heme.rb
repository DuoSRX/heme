class Heme < Formula
  desc "Demand-driven streaming image engine and 15 built-in codecs in pure Blood"
  homepage "https://heme.cc/"
  version "0.5.0"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.5.0/heme-v0.5.0-macos-arm64.tar.gz"
      sha256 "c49ca93b57f55964a55cf40d308caf25c1917676179418e86d0d349047ff11d6"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.5.0/heme-v0.5.0-linux-arm64.tar.gz"
      sha256 "f03dcf6b352b0bd92d34903f4f92a77762da5f5ffb0efbf7e270c3d8e18339db"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.5.0/heme-v0.5.0-linux-x86_64.tar.gz"
      sha256 "85508ee156fde4d2ae72885f2e932dde0b749db6afe33d0e7003ef1e0cb4364c"
    end
  end

  def install
    bin.install "heme"
    doc.install "README.md", "CHANGELOG.md", "LICENSE"
  end

  test do
    assert_match "heme #{version}", shell_output("#{bin}/heme --version")
  end
end
