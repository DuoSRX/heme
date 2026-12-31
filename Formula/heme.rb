class Heme < Formula
  desc "Demand-driven streaming image engine and 15 built-in codecs in pure Blood"
  homepage "https://heme.cc/"
  version "0.7.1"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.1/heme-v0.7.1-macos-arm64.tar.gz"
      sha256 "eddb86e747fa6e07a961c2b36f11cab8eddeaacf448ebfca436db617f404e19a"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.1/heme-v0.7.1-linux-arm64.tar.gz"
      sha256 "5703f300939ffbf61bcf13068c2f3830e076b654bca058ab0bdcc8c90bb6bc7f"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.1/heme-v0.7.1-linux-x86_64.tar.gz"
      sha256 "bc11e6a8e36742de9be3bbcdeb4fb2a2df01f800f401ffcc804766f175b11eb0"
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
