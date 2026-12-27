class Heme < Formula
  desc "Demand-driven streaming image engine and 15 built-in codecs in pure Blood"
  homepage "https://xavier-perez.com/heme/"
  version "0.3.0"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.3.0/heme-v0.3.0-macos-arm64.tar.gz"
      sha256 "9fed90b918502b137504c99257aca07c82f4b21969a5ee1faea32e59516f4f89"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.3.0/heme-v0.3.0-linux-arm64.tar.gz"
      sha256 "84a69577b006270977a0cf9cc889bd3387d24d64342343563a78881912aa99ef"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.3.0/heme-v0.3.0-linux-x86_64.tar.gz"
      sha256 "1276f003a01c2bdfbba8f673aff860c9b86404f9b22196158c610d9600da6a0e"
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
